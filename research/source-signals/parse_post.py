"""Turn a captured post into picks (PREREG.md). Typed sheet fields win (they cover picks shown only in images);
otherwise conservative text rules. Anything not read with confidence is returned as unparsed, never guessed."""
import re
STATS = [  # (pattern, sport, stat)
    (r'receiving\s*(?:yds|yards)|rec\s*yds|rec\.?\s*yards', 'NFL', 'Receiving yards'), (r'rush(?:ing)?\s*(?:yds|yards)', 'NFL', 'Rushing yards'),
    (r'pass(?:ing)?\s*(?:yds|yards)', 'NFL', 'Passing yards'), (r'receptions|\brecs?\b|catches', 'NFL', 'Receptions'),
    (r'total\s*bases|\btb\b', 'MLB', 'Total bases'), (r'strikeouts|\bks?\b', 'MLB', 'Strikeouts'), (r'\brbis?\b', 'MLB', 'RBIs'),
    (r'\bhits?\b', 'MLB', 'Hits'), (r'home\s*runs?|\bhrs?\b|homers?|dingers?', 'MLB', 'Home runs'),
    (r'rebounds|\brebs?\b|boards', 'NBA', 'Rebounds'), (r'assists|\basts?\b|dimes', 'NBA', 'Assists'),
    (r'threes|3-?pointers|\b3pm\b|\b3s\b|triples', 'NBA', 'Threes'), (r'points|\bpts\b', 'NBA', 'Points')]
NAME = r"([A-Z][a-zA-Z'\.\-]+(?:\s+(?:[A-Z][a-zA-Z'\.\-]+|Jr\.?|Sr\.?|II|III|IV))+)"
SIDE = r'((?i:over|under|o|u))'
NUM = r'(\d+(?:\.\d+)?)'
PRICE = r'([+-]\d{3,4})'

def stat_of(s, sport=None):
    for pat, sp, st in STATS:
        if re.search(pat, s, re.I) and (not sport or sp == sport.upper()): return sp, st
    return None, None

def typed_pick(t):
    sport, stat = (t.get('sport') or '').upper() or None, t.get('market')
    if stat:
        sp, st = stat_of(stat, sport); sport, stat = sport or sp, st or stat
    side = (t.get('side') or '').lower()
    side = 'Over' if side.startswith('o') or side in ('yes', 'y') else 'Under' if side.startswith('u') or side in ('no', 'n') else None
    num = lambda k: float(re.sub(r'[^0-9.\-]', '', t[k])) if t.get(k) and re.search(r'\d', t[k]) else None
    prob = num('probability'); prob = prob / 100 if prob is not None and prob > 1 else prob
    line = num('line')
    if stat == 'Home runs' and line is None: line = .5
    return {'sport': sport, 'player': t.get('player'), 'stat': stat, 'side': side or 'Over', 'line': line,
            'price': t.get('price') or None, 'probability': prob, 'projection': num('projection'), 'typed': True}

def parse(text, typed=None):
    """Returns (picks, unparsed_lines)."""
    if typed and typed.get('player') and typed.get('market'):
        return [typed_pick(typed)], []
    picks, unparsed = [], []
    for line in re.split(r'[\n;•]+', text or ''):
        s = line.strip()
        if not s or not re.search(r'\d|home\s*run|\bhr\b|homer', s, re.I): continue
        price = (re.search(PRICE + r'(?!\d)', s) or [None, None])[1]
        prob = re.search(NUM + r'\s*%', s); prob = float(prob[1]) / 100 if prob else None
        proj = re.search(r'proj(?:ection|ected)?\s*[:=]?\s*' + NUM, s, re.I)
        m = (re.search(NAME + r'\s+' + SIDE + r'\s*' + NUM + r'\s+([A-Za-z0-9\s\.]+)', s) or
             re.search(NAME + r'\s+([A-Za-z0-9\s\.]+?)\s+' + SIDE + r'\s*' + NUM + r'\b', s))
        if m:
            g = m.groups()
            if re.fullmatch(SIDE, g[1], re.I): name, side, ln, st_text = g
            else: name, st_text, side, ln = g
            sport, stat = stat_of(st_text)
            if stat:
                picks.append({'sport': sport, 'player': name.strip(), 'stat': stat, 'side': 'Over' if side.lower().startswith('o') else 'Under',
                              'line': float(ln), 'price': price, 'probability': prob, 'projection': float(proj[1]) if proj else None, 'typed': False})
                continue
        hr = re.search(NAME + r'\s+(?i:.{0,25}?(?:home\s*run|\bhr\b|homer|dinger))', s)
        if hr and not re.search(r'\bunder\b|\bno\b', s, re.I):
            exp = re.search(r'proj(?:ection|ected)?\s*[:=]?\s*' + NUM, s, re.I)
            picks.append({'sport': 'MLB', 'player': hr[1].strip(), 'stat': 'Home runs', 'side': 'Over', 'line': .5, 'price': price,
                          'probability': prob, 'projection': float(exp[1]) if exp else None, 'typed': False})
            continue
        unparsed.append(s)
    return picks, unparsed

if __name__ == '__main__':
    tests = ["Jarrett Allen O 7.5 rebounds (-115)", "Jalen Brunson points over 25.5 -110 | 58%", "Aaron Judge to hit a HR +280",
             "Ja'Marr Chase Over 74.5 receiving yards. Projection: 86.4", "Shohei Ohtani homer proj 0.31", "Nikola Jokic U 11.5 reb",
             "Lock of the day: lakers ml"]
    for t in tests: print(t, '->', parse(t))
