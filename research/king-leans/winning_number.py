# What PRA leads a slate, by its number of games, and is that number steady? python3 winning_number.py PLAYERS.csv GAMES.csv ARCHIVE.json
import sys,json,math,numpy as np,pandas as pd
p=pd.read_csv(sys.argv[1],usecols=['game_id','game_date','season','team_abbreviation','athlete_id','athlete_display_name','points','rebounds','assists','minutes'],low_memory=False);g=pd.read_csv(sys.argv[2])
for c in('points','rebounds','assists','minutes'):p[c]=pd.to_numeric(p[c],errors='coerce').fillna(0)
p['pra']=p.points+p.rebounds+p.assists
# 1. Every box score against the final score, and against the list of games.
s=p.groupby(['game_id','team_abbreviation']).points.sum().reset_index();f=pd.concat([g[['game_id','home','home_score']].set_axis(['game_id','team_abbreviation','score'],axis=1),g[['game_id','away','away_score']].set_axis(['game_id','team_abbreviation','score'],axis=1)]);m=s.merge(f,on=['game_id','team_abbreviation'],how='outer',indicator=True)
bad=m[(m._merge=='both')&(m.points!=m.score)];print('team box scores',len(s),'matched',int((m._merge=='both').sum()),'points differ',len(bad),'| box only',int((m._merge=='left_only').sum()),'| final only',int((m._merge=='right_only').sum()));print('biggest gaps',(bad.points-bad.score).abs().sort_values(ascending=False).head(8).tolist());print('doubles',int(p.duplicated(['game_id','athlete_id']).sum()))
d2=g.groupby('date').game_id.nunique();d1=p.groupby('game_date').game_id.nunique();x=pd.concat([d1,d2],axis=1,keys=['box','list']).fillna(0);odd=x[x.box!=x.list];print('nights where the number of games differs',len(odd),'of',len(x));print(odd.head(12).to_string())
wrong=set(bad.game_id[(bad.points-bad.score).abs()>0]);dates=set(p.game_date[p.game_id.isin(wrong)])|set(odd.index)
D=p.groupby('game_date').agg(n=('game_id','nunique'),w=('pra','max'),s=('season','first')).reset_index();i=p.groupby('game_date').pra.idxmax();D['who']=p.loc[i,'athlete_display_name'].values
print('highest',D.nlargest(8,'w')[['game_date','who','w','n']].values.tolist())
# 2. This season against the site's own archive.
a=json.load(open(sys.argv[3]));best={};ng={}
for k,l in a['pg'].items():
    for r in l:
        if r[5] and r[5]>0 and None not in(r[6],r[8],r[9]):best[r[1]]=max(best.get(r[1],0),r[6]+r[8]+r[9]);ng.setdefault(r[1],set()).add(r[0])
c=[(r.game_date,r.w,best.get(r.game_date),r.n,len(ng.get(r.game_date,()))) for r in D[D.s==2027].itertuples()];print('archive nights compared',sum(v[2] is not None for v in c),'different',[v for v in c if v[2] is not None and (v[1]!=v[2] or v[3]!=v[4])])
# 3. The table, with and without the doubtful nights.
G=[('2-4',2,4),('5-7',5,7),('8-10',8,10),('11+',11,16)];X=(40,45,50,55,60,65)
def tab(D):return {k:(len(w),round(w.mean(),1),*(round(100*(w<=x).mean()) for x in X)) for k,a,b in G for w in [D.w[D.n.between(a,b)]]}
clean=D[~D.game_date.isin(dates)];print('all',tab(D));print('clean',len(clean),tab(clean))
# 4. Older seasons as a forecast of the later ones.
O,H=clean[clean.s<2025],clean[clean.s>=2025];print('older',tab(O));print('later',tab(H))
for k,a,b in G:
    o,h=O.w[O.n.between(a,b)],H.w[H.n.between(a,b)];print(k,'average',round(o.mean(),1),'->',round(h.mean(),1),'t',round((h.mean()-o.mean())/math.sqrt(o.var()/len(o)+h.var()/len(h)),2),'| worst gap in "enough"',max((abs((o<=x).mean()-(h<=x).mean()),x) for x in X))
def slope(D):q=D[D.n>=2];r=np.polyfit(q.n,q.w,1);e=q.w-np.polyval(r,q.n);return round(r[0],3),round(r[0]/math.sqrt(e.var()/((q.n-q.n.mean())**2).sum()),1)
print('extra PRA per extra game (t): older',slope(O),'later',slope(H),'each season',{int(s):slope(clean[clean.s==s]) for s in sorted(clean.s.unique())})
r=np.polyfit(O.n[O.n>=2],O.w[O.n>=2],1);q=H[H.n>=2];print('later nights missed by',round((q.w-np.polyval(r,q.n)).abs().mean(),2),'with the slate size,',round((q.w-O.w[O.n>=2].mean()).abs().mean(),2),'without')
q=clean[clean.n>=2];b=q.assign(k=q.n.clip(upper=13)).groupby('k').w;rng=np.random.default_rng(1)
for k,w in b:print('games',k,[len(w),round(w.mean(),1),int(round(w.quantile(.25))),int(round(w.quantile(.75))),*(int(round(100*(w<=x).mean())) for x in(45,50,55,60))],'average 95% range',np.percentile([rng.choice(w,len(w)).mean() for _ in range(1000)],[2.5,97.5]).round(1))
