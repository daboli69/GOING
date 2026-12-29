"""Chance that a count goes over a line: negative binomial with this mean and size, summed term by term (numpy only)."""
import numpy as np
def sf(line,mean,size):
    line,mean,size=np.broadcast_arrays(np.floor(np.asarray(line,float)),np.asarray(mean,float),np.asarray(size,float));q=mean/(size+mean);p=np.exp(-size*np.log1p(mean/size));c=np.where(line>=0,p,0.);top=int(np.nanmax(line)) if line.size and np.isfinite(line).any() else -1
    for y in range(top):p=p*(y+size)/(y+1)*q;c=c+np.where(line>y,p,0.)
    return np.clip(1-c,0,1)
