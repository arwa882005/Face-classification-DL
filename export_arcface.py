import json,shutil
from pathlib import Path
import numpy as np,pandas as pd
from src.components import ROOT,create
from src.organizer import sheets
from compare_arcface import trial

def export(folder):
    config=json.loads((ROOT/'arcface.json').read_text())
    if config['embedder']!=json.loads((folder/'config.json').read_text())['arcface']['embedder']:
        raise ValueError('Wrong checkpoint for cached embeddings')
    out=folder/'threshold_review'
    out.mkdir(exist_ok=False)
    (out/'previews').mkdir()
    shutil.copytree(folder/'aligned',out/'aligned')
    f=pd.read_csv(folder/'faces.csv',dtype=str,keep_default_na=False)
    X=np.load(folder/'embeddings.npy')
    summaries=[]
    for name,spec in config['modes'].items():
        labels,stats=trial(X,spec,f.photo_id)
        f[name]=labels
        summaries.append(dict(mode=name,cutoff=spec['options']['cutoff'],**stats))
        for row in f.to_dict('records'):
            orig=(ROOT/'input_photos'/row['source']).resolve()
            if not orig.is_relative_to((ROOT/'input_photos').resolve()):raise ValueError(orig)
            dest=out/name/row[name]/(row['photo_id']+orig.suffix)
            dest.parent.mkdir(exist_ok=True,parents=True)
            if not dest.exists(): shutil.copy2(orig,dest)
        sheets(out,f.to_dict('records'),name)
    (out/'config.json').write_text(json.dumps(config,indent=2))
    f.to_csv(out/'faces.csv',index=False)
    pd.DataFrame(summaries).to_csv(out/'comparison.csv',index=False)
    print(out,summaries)

if __name__=='__main__':
    import sys
    export(Path(sys.argv[1]))
