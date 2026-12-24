"""Optional research weight setup. No user photos are sent anywhere."""
from pathlib import Path
import hashlib, shutil, tempfile, urllib.request, zipfile

ROOT=Path(__file__).resolve().parent
def setup():
    for name in ('input_photos','results','models'):
        (ROOT/name).mkdir(exist_ok=True)
    items=[
        ('models/.deepface/weights/retinaface.h5',
         'https://github.com/serengil/deepface_models/releases/download/v1.0/retinaface.h5',
         'ecb2393a89da3dd3d6796ad86660e298f62a0c8ae7578d92eb6af14e0bb93adf'),
        ('models/arcface/w600k_r50.onnx',
         'https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_l.zip',
         '4c06341c33c2ca1f86781dab0e829f88ad5b64be9fba56e56bc9ebdefc619e43')]
    for rel,url,digest in items:
        dest=ROOT/rel
        dest.parent.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
            path=Path(tmp)/dest.name
            if dest.exists():
                path=dest
            elif url.endswith('.zip'):
                archive=Path(tmp)/'weights.zip'
                print('Downloading',url,flush=True)
                urllib.request.urlretrieve(url,archive)
                with zipfile.ZipFile(archive) as z,z.open(dest.name) as f,path.open('wb') as out:
                    shutil.copyfileobj(f,out)
            else:
                print('Downloading',url,flush=True)
                urllib.request.urlretrieve(url,path)
            if hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
                raise ValueError(f'Unexpected checksum for {dest.name}. Verify the official release.')
            if path!=dest: path.rename(dest)
            print('Verified',rel)

if __name__=='__main__': setup()
