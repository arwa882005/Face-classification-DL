import numpy as np
import pandas as pd
import json

def evaluate(folder):
    f=pd.read_csv(folder/'faces.csv',dtype=str,keep_default_na=False)
    if f.empty or f.identity.str.strip().eq('').any():
        raise ValueError('Label each face in faces.csv first. Use IGNORE for false detections.')
    f=f[f.identity.str.strip()!='IGNORE'].copy()
    if f.empty: raise ValueError('No labeled faces')
    result={}
    for name in json.loads((folder/'config.json').read_text())['modes']:
        labels=f[name].where(f[name]!='Unassigned',f.face)
        c=pd.crosstab(labels,f.identity.str.strip()).to_numpy(dtype=float)
        s,t=c.sum(1),c.sum(0)
        tp=(c*(c-1)).sum()
        p=tp/max((s*(s-1)).sum(),1)
        r=tp/max((t*(t-1)).sum(),1)
        bp=(c**2/s[:,None]).sum()/len(f)
        br=(c**2/t).sum()/len(f)
        result[name]=dict(precision=p,recall=r,F1=2*p*r/max(p+r,1e-12),B3=2*bp*br/(bp+br),
            purity=c.max(1).sum()/len(f),coverage=1-(s==1).sum()/len(f),
            mixed_rate=((c>0).sum(1)>1).sum()/max(1,(s>1).sum()))
    return pd.DataFrame(result).T
