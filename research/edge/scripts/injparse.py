import subprocess,re,os,json,glob,sys
from datetime import datetime,timedelta,timezone
D=__import__('os').environ.get('EDGE_RAW','raw/')+'inj/'
STAT=('Out','Questionable','Doubtful','Probable','Available')
TEAMS=None
def parse(path):
    txt=subprocess.run(['pdftotext','-layout',path,'-'],capture_output=True,text=True).stdout
    rows=[];team=None;matchup=None;gdate=None
    rx=re.compile(r"([A-Z][A-Za-z'\.\-]*(?: [A-Za-z'\.\-]+)*, [A-Za-z'\.\-]+(?: [A-Za-z'\.\-]+)*)\s{2,}(Out|Questionable|Doubtful|Probable|Available)\b")
    for line in txt.split('\n'):
        m=re.search(r'(\d\d/\d\d/\d{4})',line)
        if m: gdate=m.group(1)
        m=re.search(r'\b([A-Z]{2,4}@[A-Z]{2,4})\b',line)
        if m: matchup=m.group(1)
        m=re.search(r'([A-Z][a-z0-9]+(?: [A-Z0-9][a-z0-9]+)* (?:Hawks|Celtics|Nets|Hornets|Bulls|Cavaliers|Mavericks|Nuggets|Pistons|Warriors|Rockets|Pacers|Clippers|Lakers|Grizzlies|Heat|Bucks|Timberwolves|Pelicans|Knicks|Thunder|Magic|76ers|Suns|Trail Blazers|Kings|Spurs|Raptors|Jazz|Wizards))',line)
        if m: team=m.group(1)
        m=rx.search(line)
        if m: rows.append(dict(date=gdate,matchup=matchup,team=team,player=m.group(1).strip(),status=m.group(2)))
    return rows
def stamp(fn):
    m=re.search(r'(\d{4}-\d\d-\d\d)_(\d\d)_(\d\d)(AM|PM)',fn)
    d,h,mi,ap=m.groups();h=int(h)%12+(12 if ap=='PM' else 0)
    # ET = UTC-5 in Nov/Dec
    return (datetime.fromisoformat(d)+timedelta(hours=h+5,minutes=int(mi))).replace(tzinfo=timezone.utc).timestamp()
if __name__=='__main__':
    out={}
    files=sorted(glob.glob(D+'*.pdf'))
    for f in files:
        try: out[os.path.basename(f)]=dict(t=stamp(f),rows=parse(f))
        except Exception as e: print('fail',f,e)
    json.dump(out,open(__import__('os').environ.get('EDGE_RAW','raw/')+'injury.json','w'))
    print(len(out),'reports', sum(len(v['rows']) for v in out.values()),'rows')
    k=sorted(out)[40];print(k,out[k]['rows'][:5])
