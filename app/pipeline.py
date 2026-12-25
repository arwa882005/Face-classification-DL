"""Runs the unchanged organize() from src/ and reports real progress.

The detector and embedder are wrapped only to count calls and to remember results per picture,
so photos that were processed before are not computed again. Clustering always runs on all faces.
"""
import ast, hashlib, json, shutil, threading, time, traceback

import numpy as np
import pandas as pd

from src.components import ROOT, Detection, create
from src.organizer import organize

from .library import open_rgb

MODE = 'expanded'


def digest(array):
    return hashlib.sha256(repr(array.shape).encode() + np.ascontiguousarray(array).tobytes()).hexdigest()


class Remember:
    """Loads a component only when a picture is not in the cache."""
    def __init__(self, spec, status, stage):
        self.spec, self.status, self.stage, self.model = spec, status, stage, None

    def load(self):
        if self.model is None:
            self.status.update(state='loading')
            self.model = create(self.spec)
            self.status.update(state=self.stage)
        return self.model


class Detector(Remember):
    def __init__(self, spec, status, file):
        super().__init__(spec, status, 'detecting')
        self.file, self.known = file, {}
        if file.exists():
            for line in file.read_text(encoding='utf-8').splitlines():
                try:
                    entry = json.loads(line)
                except ValueError:      # last line of an interrupted write
                    continue
                self.known[entry['key']] = entry['faces']

    def forget(self, rgb):
        faces = self.known.pop(digest(rgb), [])
        tmp = self.file.with_name('tmp_' + self.file.name)
        tmp.write_text('\n'.join(json.dumps(dict(key=k, faces=f)) for k, f in self.known.items()), encoding='utf-8')
        tmp.replace(self.file)
        return [Detection(tuple(f['box']), np.array(f['landmarks']), f['confidence']) for f in faces]

    def detect(self, rgb):
        key = digest(rgb)
        if key not in self.known:
            faces = self.load().detect(rgb)
            self.known[key] = [dict(box=list(f.box), landmarks=np.asarray(f.landmarks).tolist(),
                                    confidence=f.confidence) for f in faces]
            with self.file.open('a', encoding='utf-8') as stream:
                stream.write('\n' + json.dumps(dict(key=key, faces=self.known[key])))
        found = [Detection(tuple(f['box']), np.array(f['landmarks']), f['confidence']) for f in self.known[key]]
        self.status['done'] += 1
        self.status['faces'] += len(found)
        return found


class Embedder(Remember):
    def __init__(self, spec, status, file):
        super().__init__(spec, status, 'embedding')
        self.file, self.known = file, {}
        if file.exists():
            with np.load(file, allow_pickle=False) as saved:
                self.known = dict(zip(saved['keys'].tolist(), saved['vectors']))

    def embed(self, batch):
        self.status.update(state='embedding')
        keys = [digest(crop) for crop in batch]
        new = [i for i, key in enumerate(keys) if key not in self.known]
        if new:
            for i, vector in zip(new, self.load().embed(np.stack([batch[i] for i in new]))):
                self.known[keys[i]] = vector
        return np.stack([self.known[key] for key in keys])

    def save(self):
        if self.known:
            tmp = self.file.with_name('tmp_' + self.file.name)
            np.savez(tmp, keys=np.array(list(self.known)), vectors=np.stack(list(self.known.values())))
            tmp.replace(self.file)
        else:
            self.file.unlink(missing_ok=True)


class Clusterer:
    def __init__(self, spec, status):
        self.inner, self.status = create(spec), status

    def cluster(self, vectors):
        self.status.update(state='grouping')
        return self.inner.cluster(vectors)


class Runner:
    """One run at a time, in one background thread."""
    def __init__(self, library, components=None):
        self.library = library
        config = json.loads((ROOT / 'arcface.json').read_text(encoding='utf-8-sig'))
        self.config = dict(config, modes={MODE: config['modes'][MODE]})
        self.status = dict(state='idle', done=0, total=0, faces=0, seconds=0, error=None)
        self.busy = threading.Lock()
        # A cache is only valid for the settings and model that produced it
        tag = lambda *specs: hashlib.sha256(json.dumps(specs, sort_keys=True).encode()).hexdigest()[:10]
        self.components = components or (
            Detector(config['detector'], self.status, library.cache / f"detections_{tag(config['detector'])}.jsonl"),
            create(config['aligner']),
            Embedder(config['embedder'], self.status,
                     library.cache / f"embeddings_{tag(config['embedder'], config['aligner'])}.npz"),
            {MODE: Clusterer(config['modes'][MODE], self.status)})

    def forget(self, path):
        """Remove the cached results of a deleted picture."""
        detector, aligner, embedder, _ = self.components
        rgb = np.asarray(open_rgb(path))
        for face in detector.forget(rgb):
            try:
                embedder.known.pop(digest(aligner.align(rgb, face)), None)
            except ValueError:       # a face that could not be aligned was never embedded
                pass
        embedder.save()

    def start(self):
        if not self.library.state['photos']:
            raise ValueError('Import photos first')
        if not self.busy.acquire(blocking=False):
            return False
        if self.library.previous and self.library.previous[0] == 'delete':
            self.library._remember(None)      # restoring a photo during a run would lose its faces
        self.status.update(state='detecting', done=0, faces=0, seconds=0, error=None,
                           total=len(self.library.state['photos']))
        threading.Thread(target=self._work, daemon=True).start()
        return True

    def _work(self):
        start = time.perf_counter()
        try:
            self.run()
            self.status.update(state='done', seconds=round(time.perf_counter() - start, 1))
        except Exception as error:
            traceback.print_exc()
            missing = isinstance(error, FileNotFoundError) or 'NoSuchFile' in type(error).__name__
            self.status.update(state='failed', error='models' if missing else 'unknown')
        finally:
            self.busy.release()

    def run(self):
        library = self.library
        runs = library.root / 'runs'
        out = organize(self.config, library.photos_dir, runs, self.components)
        if hasattr(self.components[2], 'save'):
            self.components[2].save()
        read = lambda name: pd.read_csv(out / name, dtype=str, keep_default_na=False)
        with library.lock:
            by_file = {p['file']: pid for pid, p in library.state['photos'].items()}
        table = read('faces.csv')
        photos = {by_file[r['source']]: r['error'] for r in read('photos.csv').to_dict('records')
                  if r['source'] in by_file}
        rows, keep = [], []
        for number, r in enumerate(table.to_dict('records')):
            if r['source'] in by_file:
                keep.append(number)
                rows.append(dict(photo=by_file[r['source']], box=ast.literal_eval(r['box']),
                                 confidence=float(r['confidence']),
                                 cluster=None if r[MODE] == 'Unassigned' else r[MODE]))
        library.apply_run(rows, np.load(out / 'embeddings.npy')[keep] if keep else np.empty((0, 512)), photos)
        for pid in photos:
            library.draw_faces(pid)       # so that the People page opens at once
        # organize() copies every photo into its folders, so keep only the latest run
        for old in runs.iterdir():
            if old.is_dir() and old != out:
                shutil.rmtree(old, ignore_errors=True)
        return out
