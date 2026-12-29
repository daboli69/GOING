# Do top players do more in games we lean Over, and who gains most when a game does go over? python3 targets.py GAMES.csv A.csv B.csv C.csv FACTS_DIR
import sys,json,math,numpy as np,pandas as pd
g=pd.read_csv(sys.argv[1],dtype={'game_id':str}).set_index('game_id');g['dev']=g.home_score+g.away_score-g.total_close;old=g.season<2025
x=0
for f in sys.argv[2:5]:e=pd.read_csv(f,dtype={'game_id':str}).set_index('game_id').edge.reindex(g.index);x=x+e/e[old&(e!=0)].std()/3
g['x']=x;R=[]
for y in range(2019,2028):
    for date,n,best,rows in json.load(open(f'{sys.argv[5]}/facts-{y}.json')):
        q=sorted(rows,key=lambda r:-r[10]['pra'][0]);rank={};tr={}
        for i,r in enumerate(q):
            tr[r[3]]=tr.get(r[3],0)+1
            if r[2] not in g.index:continue
            s=r[10]
            if s['pra'][0]>=25:R.append(dict(y=y,date=date,g=r[2],place=i+1,opt=tr[r[3]],pos=r[6],sp=r[7],over=r[9],x=g.x[r[2]],dev=g.dev[r[2]],n=n,lead=s['pra'][3]==best['pra'],ch=s['pra'][1],**{k+a:s[k][b] for k in('pra','pts','reb','ast') for a,b in(('P',0),('V',3))}))
P=pd.DataFrame(R);P['late']=P.y>=2025
def cl(d,v):
    m=v.mean();u=(v-m).groupby(d.date).sum();return m,m/(math.sqrt((u**2).sum())/len(d)) if len(d)>5 else 0
P['call']=np.where(P.x>=.954,'lean Over',np.where(P.x<=-.954,'lean Under','no lean'))
for lab,L in(('older',False),('HELD BACK',True)):
    D=P[P.late==L];print('\n==',lab,len(D))
    for grp,mask in(('all 25+ projected',D.place>0),('top ten of the night',D.place<=10)):
        for c in('lean Over','no lean','lean Under'):
            d=D[mask&(D.call==c)];m,t=cl(d,d.praV-d.praP);print(f"{grp:22} {c:11} n {len(d):5} projected {d.praP.mean():.1f} got {d.praV.mean():.1f} diff {m:+.2f} t {t:+.1f} | beat projection {100*(d.praV>d.praP).mean():.0f}% 20%+ above {100*(d.praV>=1.2*d.praP).mean():.0f}% below {100*(d.praV<=.8*d.praP).mean():.0f}% | led {d.lead.mean()*100:.1f}% exp {d.ch.mean()*100:.1f}% | game over {100*(d.dev>0).mean():.0f}% | pts {(d.ptsV-d.ptsP).mean():+.2f} reb {(d.rebV-d.rebP).mean():+.2f} ast {(d.astV-d.astP).mean():+.2f}")
    print('who gains when the game goes over: PRA against projection, over games minus under games')
    D=D.assign(diff=D.praV-D.praP,ov=D.dev>0,side=np.where(D.sp<=-5,'favorite 5+',np.where(D.sp>=5,'underdog 5+','close')))
    for k in('opt','pos','side'):
        print('  ',k,{str(v):f"{d['diff'][d.ov].mean()-d['diff'][~d.ov].mean():+.1f} (over {d['diff'][d.ov].mean():+.1f}, n {len(d)})" for v,d in D[D.opt<=3].groupby(k)})
    b=D.assign(high=pd.cut(D.over,[-99,-4,4,99],labels=['low total','middle','high total']));print('   book total against the slate',{str(v):f"proj {d.praP.mean():.1f} got {d.praV.mean():.1f} diff {d['diff'].mean():+.2f} 20%+ {100*(d.praV>=1.2*d.praP).mean():.0f}% led {100*d.lead.mean():.1f}/{100*d.ch.mean():.1f}" for v,d in b[b.place<=10].groupby('high',observed=True)})
print('\nOver-lean games against games with no lean, PRA beyond projection')
P['diff']=P.praV-P.praP
def gap(d,a='lean Over',b='no lean'):
    x,y=d[d.call==a],d[d.call==b];v=0
    r=pd.concat([(x['diff']-x['diff'].mean())/len(x),-(y['diff']-y['diff'].mean())/len(y)]);v=(r.groupby(d.date.reindex(r.index)).sum()**2).sum();m=x['diff'].mean()-y['diff'].mean();return f"{m:+.2f} t {m/math.sqrt(v):+.1f} n {len(x)}"
for nm,m in(('all 25+',P.place>0),('top ten',P.place<=10),('first option',P.opt==1),('second option',P.opt==2),('third or later',P.opt>=3),('lead guard',P.pos=='PG'),('first option, lead guard',(P.opt==1)&(P.pos=='PG')),('first option, other',(P.opt==1)&(P.pos!='PG'))):
    print(f"{nm:26}",'older',gap(P[m&~P.late]),'| held back',gap(P[m&P.late]),'| all',gap(P[m]))
print('Under-lean, top ten',gap(P[(P.place<=10)],'lean Under'))
