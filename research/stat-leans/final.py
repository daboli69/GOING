# The frozen mix. python3 final.py A.csv D.csv OUT.csv
import sys,pandas as pd
a,d=(pd.read_csv(f,dtype={'game_id':str,'athlete_id':str}).set_index(['stat','game_id','athlete_id']) for f in sys.argv[1:3]);assert len(a)==len(d);d=d.reindex(a.index)
o=a[['date']].assign(boost=1.15*(a.boost+d.boost)/2,adj_over=d.adj_over,adj_under=d.adj_under);assert o.notna().all().all();o.reset_index().to_csv(sys.argv[3],index=False)
