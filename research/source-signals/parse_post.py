"""Turn a captured post into picks (PREREG.md). Typed sheet fields win (they cover picks shown only in images);
otherwise conservative text rules. Anything not read with confidence is returned as unparsed, never guessed."""
import re
STATS = [  # (pattern, sport, stat)
    (r'anytime\s+(?:td|touchdown)|touchdowns?|\btds?\b', 'NFL', 'Touchdowns'),
    (r'receiving\s*(?:yds|yards)|rec\s*yds|rec\.?\s*yards', 'NFL', 'Receiving yards'), (r'rush(?:ing)?\s*(?:yds|yards)', 'NFL', 'Rushing yards'),
    (r'pass(?:ing)?\s*(?:yds|yards)', 'NFL', 'Passing yards'), (r'receptions|\brecs?\b|catches', 'NFL', 'Receptions'),
    (r'total\s*bases|\btb\b', 'MLB', 'Total bases'), (r'strikeouts|\bks?\b', 'MLB', 'Strikeouts'), (r'\brbis?\b', 'MLB', 'RBIs'),
    (r'\bhits?\b', 'MLB', 'Hits'), (r'home\s*runs?|\bhrs?\b|homers?|dingers?', 'MLB', 'Home runs'),
    (r'shots?\s+on\s+goal|\bsog\b|blocked\s+shots|saves', 'NHL', 'Shots or saves'),   # no exact Kalshi market: not graded
    (r'\bgoals?\b|anytime\s+(?:goal|scorer)|to\s+score', 'NHL', 'Goals'),
    (r'rebounds|\brebs?\b|boards', 'NBA', 'Rebounds'), (r'assists|\basts?\b|dimes', 'NBA', 'Assists'),
    (r'threes|3-?pointers|\b3pm\b|\b3s\b|triples', 'NBA', 'Threes'), (r'points|\bpts\b', 'NBA', 'Points')]
STAT_WORDS = {'shots', 'points', 'rebounds', 'assists', 'threes', 'goals', 'saves', 'receiving', 'rushing', 'passing', 'total',
              'home', 'pass', 'rush', 'rec', 'blocked', 'hits', 'strikeouts', 'anytime'}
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
    if stat in ('Home runs', 'Goals', 'Touchdowns') and line is None: line = .5   # anytime: Kalshi's 1+ strike
    return {'sport': sport, 'player': t.get('player'), 'stat': stat, 'side': side or 'Over', 'line': line,
            'price': t.get('price') or None, 'probability': prob, 'projection': num('projection'), 'typed': True}

TEAM = r"([A-Z][A-Za-z\.'&\-]+(?:\s+[A-Z][A-Za-z\.'&\-]+){0,3}|[A-Z]{2,4})"

def game_pick(s):
    """Moneylines and spreads: 'CAR ML -150', 'Gardner-Webb +29.5 (-106)', 'Nashville Predators moneyline'."""
    good = re.search(r'good\s+to\s+' + r'([+-]?\d+(?:\.\d+)?)', s, re.I)
    m = re.search(TEAM + r'\s+(?i:(regulation\s+)?(?:ml|moneyline|to\s+win))\b', s)
    if m:
        price = (re.search(PRICE + r'(?!\d)', s[m.end():]) or [None, None])[1]
        return {'kind': 'regulation_ml' if m[2] else 'ml', 'team': m[1].strip(), 'price': price, 'good_to': good[1] if good else None}
    m = re.search(TEAM + r'\s+([+-]\d+\.5)\b(?!\s*(?i:pts|points|reb|ast))', s)
    if m:
        price = (re.search(r'\(?' + PRICE + r'\)?', s[m.end():]) or [None, None])[1]
        return {'kind': 'spread', 'team': m[1].strip(), 'line': float(m[2]), 'price': price, 'good_to': good[1] if good else None}
    return None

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
            words = name.split()                     # stat words caught at the end of a name belong to the stat
            while len(words) > 2 and words[-1].lower() in STAT_WORDS:
                st_text = words.pop() + ' ' + st_text
            name = ' '.join(words)
            sport, stat = stat_of(st_text)
            if stat:
                picks.append({'sport': sport, 'player': name.strip(), 'stat': stat, 'side': 'Over' if side.lower().startswith('o') else 'Under',
                              'line': float(ln), 'price': price, 'probability': prob, 'projection': float(proj[1]) if proj else None, 'typed': False})
                continue
        g = None if re.search(r'\b(?i:over|under|o|u)\s*\d', s) else game_pick(s)
        if g:
            picks.append({'sport': None, 'player': None, 'stat': g['kind'], 'side': None, 'line': g.get('line'), 'team': g['team'],
                          'price': g['price'], 'good_to': g['good_to'], 'probability': prob, 'projection': None, 'typed': False})
            continue
        td = re.search(NAME + r'\s+(?i:anytime\s+(?:td|touchdown)(?:\s*scorer)?)', s)
        if td:
            picks.append({'sport': 'NFL', 'player': td[1].strip(), 'stat': 'Touchdowns', 'side': 'Over', 'line': .5, 'price': price,
                          'probability': prob, 'projection': None, 'typed': False})
            continue
        goal = re.search(NAME + r'\s+(?i:(?:anytime\s+(?:goal(?:\s*scorer)?|scorer)|to\s+score(?:\s+a\s+goal)?))', s)
        if goal:
            picks.append({'sport': 'NHL', 'player': goal[1].strip(), 'stat': 'Goals', 'side': 'Over', 'line': .5, 'price': price,
                          'probability': prob, 'projection': None, 'typed': False})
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
    tests = ["Adam Fox Shots on Goal UNDER 1.5 +100", "Derrick Henry anytime TD +105 · 51%", "CAR regulation ML -150 · good to -153", "Gardner-Webb +29.5 (-106) good to +27.5", "Nashville Predators ML -191",
             "Connor McDavid anytime goal +160", "Meleek Thomas Threes OVER 1.5 · +133 · our chance 48%","Jarrett Allen O 7.5 rebounds (-115)", "Jalen Brunson points over 25.5 -110 | 58%", "Aaron Judge to hit a HR +280",
             "Ja'Marr Chase Over 74.5 receiving yards. Projection: 86.4", "Shohei Ohtani homer proj 0.31", "Nikola Jokic U 11.5 reb",
             "Lock of the day: lakers ml"]
    for t in tests: print(t, '->', parse(t))
