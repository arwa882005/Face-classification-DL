"""Use the same stored aligned faces for both embedding models."""
import argparse, json, time
from datetime import datetime
from pathlib import Path
import numpy as np
import pandas as pd
from PIL import Image
from src.components import ROOT, create
from src.organizer import group_labels, sheets
from src.evaluation import evaluate

def trial(X, spec, ids):
    groups=group_labels(create(spec).cluster(X),len(ids))
    f=pd.DataFrame(dict(photo=ids,group=groups))
    grouped=f[f.group!='Unassigned']
    return groups,dict(groups=grouped.group.nunique(),grouped=len(grouped),coverage=len(grouped)/len(f),
                       largest=int(grouped.group.value_counts().max()) if len(grouped) else 0,
                       alerts=int((grouped.groupby(['group','photo']).size()>1).sum()))

def compare(source):
    original=json.loads((source/'config.json').read_text())
    cfg=json.loads((ROOT/'arcface.json').read_text())
    faces=pd.read_csv(source/'faces.csv',dtype=str,keep_default_na=False)
    if faces.empty: raise ValueError('No faces in source run')
    out=ROOT/'results'/'arcface_comparison'/datetime.now().strftime('%Y%m%d_%H%M%S_%f')
    (out/'previews').mkdir(parents=True)
    (out/'aligned').mkdir()
    crops=[]
    for fid in faces.face:
        if not fid.replace('_','').isdigit(): raise ValueError(fid)
        with Image.open(source/'aligned'/f'{fid}.png') as img:
            crop=img.convert('RGB')
            crop.save(out/'aligned'/f'{fid}.png')
            crops.append(np.asarray(crop))
    start=time.perf_counter()
    model=create(cfg['embedder'])
    X=np.concatenate([model.embed(np.stack(crops[i:i+8])) for i in range(0,len(crops),8)])
    print('ArcFace',X.shape,'in',round(time.perf_counter()-start,2),'s')
    np.save(out/'embeddings.npy',X)
    base=np.load(source/'embeddings.npy')
    assert len(base)==len(X) and np.allclose(np.linalg.norm(X,axis=1),1,atol=.001)
    grid=[]; selected=[]; modes={}
    table=faces[['face','photo_id','source','identity']].copy()
    for name,vectors,config in [('baseline',base,original),('arcface',X,cfg)]:
        for mode,spec in config['modes'].items():
            label=name+'_'+mode
            groups,stats=trial(vectors,spec,faces.photo_id)
            selected.append(dict(mode=label,cut=spec['options']['cutoff'],**stats))
            table[label]=groups
            modes[label]=spec
            if name=='baseline':
                assert groups==faces[mode].tolist(), 'Baseline reproduction mismatch'
            sheets(out,table.to_dict('records'),label)
            for t in range(15,161,5):
                test=dict(spec,options=dict(spec['options'],cutoff=t/100))
                _,metrics=trial(vectors,test,faces.photo_id)
                grid.append(dict(mode=label,cut=t/100,**metrics))
    table.to_csv(out/'faces.csv',index=False)
    (out/'config.json').write_text(json.dumps(dict(source=str(source),modes=modes,arcface=cfg,baseline=original),indent=2))
    if table.identity.str.strip().ne('').all():
        print(evaluate(out))
    pd.DataFrame(grid).to_csv(out/'sweep.csv',index=False)
    summary=pd.DataFrame(selected)
    summary.to_csv(out/'comparison.csv',index=False)
    print(summary.to_string(index=False),out,sep='\n')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path,help='Path to a completed local run')
    compare(parser.parse_args().folder)

