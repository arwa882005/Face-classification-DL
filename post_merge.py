"""Review a prior ArcFace run without rerunning either neural network."""
import argparse,json,shutil
from datetime import datetime
from pathlib import Path
import pandas as pd
import numpy as np
from src.components import ROOT,create
from src.organizer import sheets

def export(source,settings):
    source=source.resolve()
    cfg=json.loads((source/'config.json').read_text())
    if cfg['embedder']['class']!='src.arcface:ArcFace':
        raise ValueError('Expected an ArcFace run')
    f=pd.read_csv(source/'faces.csv',dtype=str,keep_default_na=False)
    cache=source
    if source.name=='threshold_review':
        cache=source.parent
        ref=pd.read_csv(cache/'faces.csv',dtype=str,keep_default_na=False)
        if not ref[['face','source']].equals(f[['face','source']]):
            raise ValueError('Embedding rows do not match face manifest')
    X=np.load(cache/'embeddings.npy',allow_pickle=False)
    if X.shape!=(len(f),512): raise ValueError('Expected one 512D embedding per face')
    merger=create(settings)
    out=source.parent/('post_merge_'+datetime.now().strftime('%Y%m%d_%H%M%S_%f'))
    out.mkdir()
    (out/'previews').mkdir()
    shutil.copytree(source/'aligned',out/'aligned')
    np.save(out/'embeddings.npy',X)
    summary=[];audit=[];alerts=[]
    for mode in cfg['modes']:
        old=f[mode].copy()
        f[mode],log=merger.merge(X,old,f.photo_id)
        audit.extend(dict(mode=mode,**entry) for entry in log)
        for row,prev in zip(f.to_dict('records'),old):
            current=row[mode]
            if any(s!='Unassigned' and not (s.startswith('Person_') and s[7:].isdigit()) for s in (prev,current)):
                raise ValueError('Unexpected folder ID')
            fname=row['photo_id']+Path(row['source']).suffix
            if Path(fname).name!=fname: raise ValueError('Invalid file name')
            original=source/mode/prev/fname
            dest=out/mode/current/fname
            dest.parent.mkdir(exist_ok=True,parents=True)
            if not dest.exists(): shutil.copy2(original,dest)
        sheets(out,f.to_dict('records'),mode)
        grouped=f[f[mode]!='Unassigned']
        duplicates=grouped.groupby([mode,'photo_id']).face.agg(list)
        alerts.extend(dict(mode=mode,group=g,photo_id=p,faces=' '.join(ids)) for (g,p),ids in duplicates.items() if len(ids)>1)
        summary.append(dict(mode=mode,before=len(set(old)-{'Unassigned'}),after=grouped[mode].nunique(),
                            grouped=len(grouped),unassigned=len(f)-len(grouped),coverage=len(grouped)/len(f),
                            alerts=sum(len(ids)>1 for ids in duplicates)))
    cfg.update(merge=settings,parent_run=str(source))
    (out/'config.json').write_text(json.dumps(cfg,indent=2))
    f.to_csv(out/'faces.csv',index=False)
    pd.DataFrame(audit).to_csv(out/'merges.csv',index=False)
    pd.DataFrame(alerts,columns=['mode','group','photo_id','faces']).to_csv(out/'same_photo_review.csv',index=False)
    pd.DataFrame(summary).to_csv(out/'comparison.csv',index=False)
    print(out)
    print(pd.DataFrame(summary).to_string(index=False))
    return out

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path,nargs='?',default=ROOT/'results/arcface_comparison/20261219_220512_858904/threshold_review')
    args=parser.parse_args()
    export(args.source,json.loads((ROOT/'merge.json').read_text()))
