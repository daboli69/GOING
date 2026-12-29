import sys,glob,json,gzip,collections,pickle;sys.path.insert(0,'data/pl');sys.path.insert(0,'data/nflbt')
from multiprocessing import Pool
import datetime as dt,bisect
from lib import N
D='data/nflbt/'
mn=lambda s:dt.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()/60
CP=[7200,5760,4320,2880,1440,360,180,90,30,5]
def one(f):
    j=json.load(gzip.open(f));tip=mn(j['commence_time']);S={};
    for b in j['bookmakers']:
        for m in b['markets']:
            if m['key']!='player_anytime_td' or m.get('period'):continue
            sp=[(mn(x['suspended_at']),mn(x['reopened_at']) if x['reopened_at'] else 1e18) for x in m.get('suspensions') or []]
            for o in m['outcomes']:
                nm=o['name'];pl=o.get('description') or '';side='Over'
                if nm in('Yes','No'):p=N(pl);side='Over' if nm=='Yes' else 'Under'
                else:p=N(nm)
                v=sorted((mn(s['recorded_at']),s['price']) for s in o['snapshots'] if s['price'] is not None)
                v=[x for x in v if x[0]<=tip]
                if not v:continue
                k=(b['key'],p,side);e=S.setdefault(k,dict(v=[],sp=sp,last=0));e['v']+=v;e['v'].sort();e['last']=max(e['last'],mn(o['last_seen_at']) if o.get('last_seen_at') else 1e18);e['nm']=pl if nm in('Yes','No') else nm
    def at(k,t):
        e=S.get(k)
        if not e or t>e['last']+2 or any(a<=t<z for a,z in e['sp']):return None
        i=bisect.bisect_right([x[0] for x in e['v']],t)-1
        return e['v'][i][1] if i>=0 else None
    R={}
    for b in json.load(gzip.open(f.replace('h_','r_')))['bookmakers']:
        for m in b['markets']:
            if m['key']!='player_anytime_td' or m.get('period'):continue
            for o in m['outcomes']:
                nm=o['name'];pl=o.get('description') or ''
                if nm=='No':continue
                p=N(pl) if nm=='Yes' else N(nm);R.setdefault(p,{})[b['key']]=(o.get('resolution'),o.get('actual_value'))
    out=[]
    for (b,p,side),e in S.items():
        if side!='Over':continue
        out.append(dict(game=j['id'],ko=j['commence_time'],home=j['home_team'],away=j['away_team'],book=b,p=p,nm=e['nm'],px=[at((b,p,'Over'),tip-c) for c in CP],un=[at((b,p,'Under'),tip-c) for c in CP],open=e['v'][0],tip=tip,last=e['last'],n=len(e['v']),res=R.get(p,{})))
    return out
if __name__=='__main__':
    with Pool(4) as x:A=[r for l in x.map(one,sorted(glob.glob(D+'h_*.gz')),chunksize=2) for r in l]
    pickle.dump(A,open('data/tj/a.pkl','wb'));print(len(A));print(A[0]);print(collections.Counter((r['book'],tuple(sorted(set(v[0] for v in r['res'].values())))) for r in A).most_common(20))
