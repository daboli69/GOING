import json,re,difflib,collections
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/cbb/';R=S+'raw/'
gm=json.load(open(S+'gamemap.json'))
norm=lambda s:re.sub(r'[^a-z]','',s.lower().replace('state','st').replace('saint','st').replace('appalachian','app'))
sim=lambda x,y:max(difflib.SequenceMatcher(None,norm(x),norm(y)).ratio(),1.0 if norm(y).startswith(norm(x)) or norm(x).startswith(norm(y)) else 0)
P=[]
for m in ['picks-2026-11','picks-2026-12']:
    P+=[r for r in json.load(open(S+m+'.json')) if r['sport']=='cbb']
SP={};TO={}
for m in json.load(open(R+'markets-KXNCAAMBSPREAD.json')): SP.setdefault(m['e'],[]).append(m)
for m in json.load(open(R+'markets-KXNCAAMBTOTAL.json')): TO.setdefault(m['e'],[]).append(m)
rows=[];cnt=collections.Counter()
for r in P:
    g=gm.get(r['game'])
    if not g: continue
    subs=list(g['markets']);
    if len(subs)!=2: continue
    s0,s1=subs
    if sim(s0,g['h'])+sim(s1,g['a'])>=sim(s1,g['h'])+sim(s0,g['a']): hs,as_=s0,s1
    else: hs,as_=s1,s0
    g['hsub']=hs;g['asub']=as_
    base={'game':r['game'],'market':r['market'],'side':r['side'],'line':r['line'],'at':r['at'],'start':r['start'],'date':r['date'],'k':r['k'],'odds':r['odds'],'prob':(r.get('tools') or {}).get(list(r['tools'])[0],{}).get('prob') if r.get('tools') else None,'proj':r['proj'],'edge':(r.get('tools') or {}).get(list(r['tools'])[0],{}).get('edge')}
    if r['market']=='Winner':
        tk=g['markets'][hs if r['side']=='home' else as_]
        rows.append({**base,'ticker':tk,'yes':True,'other':g['markets'][as_ if r['side']=='home' else hs],'hticker':g['markets'][hs]});cnt['win']+=1
    elif r['market']=='Spread':
        ev='KXNCAAMBSPREAD-'+g['event'].split('-')[1]
        L=r['line'];me,opp=(hs,as_) if r['side']=='home' else (as_,hs)
        tsub,yes=(me,True) if L<0 else (opp,False)
        want=f"{tsub} wins by over {abs(L)} points"
        hit=[m for m in SP.get(ev,[]) if m['sub']==want]
        if hit: rows.append({**base,'ticker':hit[0]['t'],'yes':yes});cnt['spr']+=1
        else: cnt['spr_miss']+=1
    else:
        ev='KXNCAAMBTOTAL-'+g['event'].split('-')[1]
        hit=[m for m in TO.get(ev,[]) if m['strike']==r['line']]
        if hit: rows.append({**base,'ticker':hit[0]['t'],'yes':r['side']=='Over'});cnt['tot']+=1
        else: cnt['tot_miss']+=1
print(cnt)
json.dump(rows,open(S+'pickrows.json','w'))
tk={}
for x in rows:
    tk[x['ticker']]=x['start']
    if x.get('other'): tk[x['other']]=x['start']
json.dump([{'ticker':t,'start':s} for t,s in tk.items()],open(S+'ticklist.json','w'))
print(len(tk))
