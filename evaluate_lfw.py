"""LFW 10-fold evaluation using aligned RGB crops and official ordered pairs."""
from pathlib import Path
import json, argparse
import numpy as np
import pandas as pd
from src.components import ROOT, create
from src.arcface import ArcFace

def evaluate(cache,pairs):
    meta=pd.read_csv(cache/'faces_112.csv')
    X=np.load(cache/'faces_112.npy',mmap_mode='r')
    df=pd.read_csv(pairs,usecols=['img1','img2','same','fold'])
    key=lambda s:'/'.join(Path(s).parts[-2:])
    ids=dict(zip(meta.path.map(key),range(len(meta))))
    assert len(ids)==len(meta)==len(X) and X.shape[1:]==(112,112,3)
    assert set(df.fold)==set(range(10)) and set(df.same)=={0,1}
    assert all(len(g)==600 and g.same.sum()==300 for _,g in df.groupby('fold'))
    a,b=[df[c].map(lambda p:ids[key(p)]).to_numpy() for c in ('img1','img2')]
    y=df.same.to_numpy()
    assert np.array_equal(meta.person.values[a]==meta.person.values[b],y)
    unique,inv=np.unique(np.r_[a,b],return_inverse=True)
    model=create(json.loads((ROOT/'arcface.json').read_text())['embedder'])
    embeddings=[]
    for i in range(0,len(unique),32):
        if i%1024==0: print(i,len(unique),flush=True)
        embeddings.append(model.embed(X[unique[i:i+32]]))
    E=np.vstack(embeddings)
    i,j=np.split(inv,2)
    d=((E[i]-E[j])**2).sum(1)
    rows=[]
    for fold in range(10):
        test=df.fold.to_numpy()==fold
        order=np.argsort(d[~test])
        t=d[~test][order]
        hits=np.cumsum(2*y[~test][order]-1)
        hits[:-1][t[1:]==t[:-1]]=-10000
        thr=t[hits.argmax()]
        pred=d[test]<=thr
        true=y[test].astype(bool)
        tp=(pred&true).sum()
        rows.append([fold+1,thr,(pred==true).mean(),2*tp/(pred.sum()+true.sum()),int((pred&~true).sum()),int((~pred&true).sum())])
    report=pd.DataFrame(rows,columns=['fold','threshold','accuracy','F1','FP','FN'])
    print(report.to_string(index=False),report.mean(),report.std(),sep='\\n')
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('cache',type=Path)
    parser.add_argument('pairs',type=Path)
    args=parser.parse_args()
    results=evaluate(args.cache,args.pairs)
    (ROOT/'results').mkdir(exist_ok=True)
    results.to_csv(ROOT/'results/arcface_lfw_folds.csv',index=False)
