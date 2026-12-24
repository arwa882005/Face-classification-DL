"""Run a temporary, local end-to-end check with a known face photo."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json,shutil,sys
import numpy as np
from src.organizer import organize,ROOT

def check(photo):
    config=json.loads((ROOT/'arcface.json').read_text())
    with TemporaryDirectory(dir=ROOT/'results') as tmp:
        source=Path(tmp)/'sample'
        source.mkdir()
        for i in range(2):
            shutil.copyfile(photo,source/f'test{i}{photo.suffix}')
        output=organize(config,source,Path(tmp)/'output')
        stats=json.loads((output/'summary.json').read_text())
        X=np.load(output/'embeddings.npy')
        print(json.dumps(stats,indent=2))
        assert len(X)>=2 and len(X)%2==0, 'Select a test photo with a detectable face'
        assert np.allclose(*np.split(X,2),atol=.0001)
        for mode in config['modes']:
            assert stats['modes'][mode]['groups']>0
            assert any((output/mode).glob('Person_*/*'))
        print('Duplicate-image smoke test passed')

if __name__=='__main__':
    check(Path(sys.argv[1]))
