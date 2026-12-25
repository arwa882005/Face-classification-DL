"""The app's own small state: photos, people and the user's corrections.

Everything lives in library/library.json (plus embeddings.npz). The clustering result of a run is an
input to this file, never the other way round: nothing here changes how the pipeline groups faces.
"""
import copy, hashlib, json, os, re, shutil, threading, traceback
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from src.components import ROOT
from src.organizer import EXTENSIONS

_config = json.loads((ROOT / 'arcface.json').read_text(encoding='utf-8-sig'))
# Squared distances already used by the project. They only decide which faces the user is asked about.
STRICT = _config['modes']['strict']['options']['cutoff']         # 0.95
EXPANDED = _config['modes']['expanded']['options']['cutoff']     # 1.15, the grouping mode of the app
VERIFICATION = 1.48   # Buffalo_L threshold on LFW, Notebooks/FaceOrganizer_Complete_Pipeline.ipynb, section 17

EMPTY = dict(version=1, photos={}, faces={}, people={}, assign={}, apart={}, unsure=[], next_person=1)


class NotFound(KeyError):
    pass


def open_rgb(path):
    """The same decoding as organize(), so face boxes fit the picture."""
    if Path(path).suffix.lower() in ('.heic', '.heif'):
        from pillow_heif import register_heif_opener
        register_heif_opener()
    with Image.open(path) as raw:
        return ImageOps.exif_transpose(raw).convert('RGB')


def taken_at(path):
    try:
        with Image.open(path) as raw:
            exif = raw.getexif()
            value = exif.get_ifd(0x8769).get(0x9003) or exif.get(0x0132)
        return datetime.strptime(str(value).strip('\x00 '), '%Y:%m:%d %H:%M:%S').isoformat()
    except (ValueError, OSError, SyntaxError):
        return None


def write_atomic(path, data):
    tmp = path.with_name(path.name + '.tmp')
    with tmp.open('wb') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    tmp.replace(path)


class Library:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.photos_dir = self.root / 'photos'
        self.cache = self.root / 'cache'
        for folder in (self.photos_dir, self.cache / 'thumb', self.cache / 'preview', self.cache / 'face'):
            folder.mkdir(parents=True, exist_ok=True)
        self.file = self.root / 'library.json'
        self.vector_file = self.root / 'embeddings.npz'
        self.lock = threading.RLock()
        self.drawing = threading.Lock()     # one derived picture at a time
        self.state = copy.deepcopy(EMPTY)
        if self.file.exists():
            self.state.update(json.loads(self.file.read_text(encoding='utf-8')))
        self.vectors = {}
        if self.vector_file.exists():
            with np.load(self.vector_file, allow_pickle=False) as saved:
                self.vectors = dict(zip(saved['ids'].tolist(), saved['vectors']))
        self.previous = None    # one step of undo: (label, state)
        self.trash = self.root / 'trash'      # deleted photos wait here while Undo is possible
        self.forget = lambda path: None       # set by the server: drops cached results of a picture

    def save(self):
        write_atomic(self.file, json.dumps(self.state, ensure_ascii=False, indent=1).encode('utf-8'))

    # ------------------------------------------------------------------ photos
    def add_photo(self, filename, data):
        """Returns (status, photo id). Exact copies are recognised by their content."""
        name = Path(filename.replace('\\', '/')).name
        if Path(name).suffix.lower() not in EXTENSIONS:
            return 'unsupported', None
        pid = hashlib.sha256(data).hexdigest()[:20]
        with self.lock:
            if pid in self.state['photos']:
                return 'duplicate', pid
            stem = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', Path(name).stem).strip(' .')[:80] or 'photo'
            if re.fullmatch(r'(?i)con|prn|aux|nul|com\d|lpt\d', stem):
                stem += '_'
            suffix, number = Path(name).suffix, 1
            path = self.photos_dir / (stem + suffix)
            while path.exists():
                number += 1
                path = self.photos_dir / f'{stem} ({number}){suffix}'
            path.write_bytes(data)
            try:
                image = open_rgb(path)
            except Exception:     # Pillow raises many types for damaged files
                path.unlink()
                return 'unreadable', None
            self.state['photos'][pid] = dict(file=path.name, name=name, width=image.width, height=image.height,
                                             date=taken_at(path), added=datetime.now().isoformat(timespec='seconds'),
                                             processed=False, error='')
            thumb = image.copy()
            thumb.thumbnail((640, 640))
            thumb.save(self.cache / 'thumb' / f'{pid}.webp', quality=82)
            self._remember(None)
            self.save()
            return 'added', pid

    def delete_photos(self, photos):
        """Takes photos out of the library. The files are erased once the deletion can no longer be undone."""
        photos = list(dict.fromkeys(photos))
        with self.lock:
            files = [self.photo(p)['file'] for p in photos]
            self._remember(None)
            self.trash.mkdir(exist_ok=True)

            def action():
                state = self.state
                state['photos'] = {i: p for i, p in state['photos'].items() if i not in photos}
                state['faces'] = {f: a for f, a in state['faces'].items() if a['photo'] not in photos}
                state['assign'] = {f: a for f, a in state['assign'].items() if f in state['faces']}
            moved = []
            try:
                for file in files:
                    if (self.photos_dir / file).exists():
                        (self.photos_dir / file).replace(self.trash / file)
                        moved.append(file)
                self._change('delete', action)
            except BaseException:
                for file in moved:
                    (self.trash / file).replace(self.photos_dir / file)
                raise

    def _remember(self, value):
        if self.previous and self.previous[0] == 'delete':
            self.purge()
        self.previous = value

    def purge(self):
        """Erase deleted photos and everything made from them. Also run at the start of the app."""
        with self.lock, self.drawing:
            kept = {p['file'] for p in self.state['photos'].values()}
            erased = False
            for path in self.trash.iterdir() if self.trash.is_dir() else ():
                if path.name in kept:         # the app stopped in the middle of a deletion
                    path.replace(self.photos_dir / path.name)
                    continue
                try:
                    self.forget(path)
                except Exception:
                    traceback.print_exc()
                path.unlink()
                erased = True
            if not erased:
                return
            for kind, known in (('thumb', 'photos'), ('preview', 'photos'), ('face', 'faces')):
                for path in (self.cache / kind).iterdir():
                    if path.stem not in self.state[known]:
                        path.unlink(missing_ok=True)
            # A run holds copies of all photos. Nothing reads it later and the next run writes a new one.
            shutil.rmtree(self.root / 'runs', ignore_errors=True)
            self.vectors = {f: v for f, v in self.vectors.items() if f in self.state['faces']}
            self._save_vectors()

    def _save_vectors(self):
        tmp = self.vector_file.with_name('embeddings.tmp.npz')
        np.savez(tmp, ids=np.array(list(self.vectors), dtype=str),
                 vectors=np.stack(list(self.vectors.values())) if self.vectors else np.empty((0, 512), np.float32))
        tmp.replace(self.vector_file)

    def photo(self, pid):
        if pid not in self.state['photos']:
            raise NotFound('photo')
        return self.state['photos'][pid]

    def media(self, kind, key):
        """Path of a derived picture, created when it is first needed. Keys are looked up, never used as paths."""
        if kind == 'face':
            face = self.face(key)
            target = self.cache / 'face' / f'{key}.webp'
            if not target.exists():
                self.draw_faces(face['photo'])
            return target
        photo = self.photo(key)
        if kind == 'original':
            return self.photos_dir / photo['file']
        target = self.cache / kind / f'{key}.webp'
        with self.drawing:
            if not target.exists():
                image = open_rgb(self.photos_dir / photo['file'])
                image.thumbnail((640, 640) if kind == 'thumb' else (2400, 2400))
                self._store(image, target, 82 if kind == 'thumb' else 90)
        return target

    @staticmethod
    def _store(image, target, quality):
        """The finished file appears at once, so a half-written picture is never served."""
        tmp = target.with_suffix('.tmp')
        image.save(tmp, 'WEBP', quality=quality, method=2)
        tmp.replace(target)

    def draw_faces(self, photo):
        """All missing face pictures of one photo, because opening the photo is the slow part."""
        with self.drawing:
            with self.lock:
                boxes = {f: a['box'] for f, a in self.state['faces'].items() if a['photo'] == photo}
                file = self.photos_dir / self.photo(photo)['file']
            targets = {f: self.cache / 'face' / f'{f}.webp' for f in boxes}
            missing = [f for f in boxes if not targets[f].exists()]
            if not missing:
                return
            image = open_rgb(file)
            for f in missing:
                x1, y1, x2, y2 = boxes[f]
                side = min(1.55 * max(x2 - x1, y2 - y1), image.width, image.height)
                left = min(max((x1 + x2 - side) / 2, 0), image.width - side)
                top = min(max((y1 + y2 - side) / 2, 0), image.height - side)
                crop = image.crop(tuple(round(v) for v in (left, top, left + side, top + side)))
                self._store(crop.resize((320, 320), Image.LANCZOS), targets[f], 86)

    # ------------------------------------------------------------------ helpers
    def face(self, fid):
        if fid not in self.state['faces']:
            raise NotFound('face')
        return self.state['faces'][fid]

    def person(self, pid):
        if pid not in self.state['people']:
            raise NotFound('person')
        return self.state['people'][pid]

    def members(self):
        groups = {pid: [] for pid in self.state['people']}
        for fid in self.state['faces']:
            pid = self.state['assign'].get(fid, {}).get('person')
            if pid:
                groups[pid].append(fid)
        return groups

    def _new_person(self, name=''):
        number = self.state['next_person']
        self.state['next_person'] = number + 1
        pid = f'p{number}'
        self.state['people'][pid] = dict(number=number, name=name, cover=None)
        return pid

    def _set(self, fid, person, manual):
        self.state['assign'][fid] = dict(person=person, manual=manual)

    # "Not the same person" is remembered between faces, so it outlives merges, splits and removed people
    def _keep_apart(self, fid, others):
        for a, b in [(fid, o) for o in others if o != fid]:
            for one, two in ((a, b), (b, a)):
                known = self.state['apart'].setdefault(one, [])
                if two not in known:
                    known.append(two)

    def _allow(self, faces):
        """The user states that these faces are one person, which replaces earlier answers."""
        faces = set(faces)
        for fid in faces & set(self.state['apart']):
            self.state['apart'][fid] = [o for o in self.state['apart'][fid] if o not in faces]

    def _barred(self, fid, faces):
        return not set(self.state['apart'].get(fid, ())).isdisjoint(faces)

    def _tidy(self):
        """Drop empty people. A lone face the user never touched is 'ungrouped', as in group_labels()."""
        for pid, faces in self.members().items():
            person = self.state['people'][pid]
            if len(faces) == 1 and not person['name'] and not person.get('favorite') and not self.state['assign'][faces[0]]['manual']:
                self._set(faces[0], None, False)
                faces = []
            if not faces:
                del self.state['people'][pid]
            elif person['cover'] not in faces:
                person['cover'] = None
        people, faces = self.state['people'], self.state['faces']
        self.state['unsure'] = [p for p in self.state['unsure'] if (p[0] in faces or p[0] in people) and p[1] in people]
        self.state['apart'] = {f: known for f, others in self.state['apart'].items()
                               if f in faces and (known := [o for o in others if o in faces])}

    def _change(self, label, action):
        """Run one user action completely or not at all, and remember the state before it."""
        with self.lock:
            before = copy.deepcopy(self.state)
            try:
                result = action()
                self._tidy()
                self.save()
            except BaseException:
                self.state = before
                raise
            self._remember((label, before))
            return result

    def undo(self):
        with self.lock:
            if not self.previous:
                raise ValueError('Nothing to undo')
            label, before = self.previous
            if label == 'delete':
                for photo in before['photos'].values():
                    if (self.trash / photo['file']).exists():
                        (self.trash / photo['file']).replace(self.photos_dir / photo['file'])
            self.state, self.previous = before, None
            self.save()

    # ------------------------------------------------------------------ a finished pipeline run
    def apply_run(self, rows, vectors, photos):
        """rows: dict(photo, box, confidence, cluster) per face, cluster None = not grouped by the pipeline.
        photos: photo id -> error text for every photo of the run."""
        with self.lock:
            state = self.state
            ids = []
            for row in rows:
                base = row['photo'] + '_' + '_'.join(map(str, row['box']))
                fid, copy_number = base, 1
                while fid in ids:
                    copy_number += 1
                    fid = f'{base}_{copy_number}'
                ids.append(fid)
            state['faces'] = {fid: dict(photo=r['photo'], box=list(r['box']), confidence=r['confidence'])
                              for fid, r in zip(ids, rows)}
            state['assign'] = {f: a for f, a in state['assign'].items() if f in state['faces']}
            for pid, error in photos.items():
                state['photos'][pid].update(processed=True, error=error)

            clusters = {}
            for fid, row in zip(ids, rows):
                if row['cluster'] is not None:
                    clusters.setdefault(row['cluster'], []).append(fid)
            for cluster in clusters.values():
                here, free = {}, []       # people already in this cluster, and faces still to place
                for fid in cluster:
                    current = state['assign'].get(fid, dict(person=None, manual=False))
                    if current['person']:
                        here[current['person']] = here.get(current['person'], 0) + 1
                    elif not current['manual']:
                        free.append(fid)
                groups = self.members()
                ranked = sorted(here, key=lambda p: (-here[p], state['people'][p]['number']))
                left = []
                for fid in free:
                    target = next((p for p in ranked if not self._barred(fid, groups[p])), None)
                    if target:
                        self._set(fid, target, False)
                        groups[target].append(fid)
                    else:
                        left.append(fid)
                new = []       # without earlier answers this is simply the cluster as the pipeline made it
                for fid in left:
                    group = next((g for g in new if not self._barred(fid, g)), None)
                    group.append(fid) if group else new.append([fid])
                for group in new:
                    if len(group) > 1:
                        target = self._new_person()
                        for fid in group:
                            self._set(fid, target, False)
            for fid in ids:
                state['assign'].setdefault(fid, dict(person=None, manual=False))
            self.vectors = {fid: np.asarray(v, dtype=np.float32) for fid, v in zip(ids, vectors)}
            self._save_vectors()
            self._remember(None)
            self._tidy()
            self.save()

    # ------------------------------------------------------------------ user actions
    def edit_person(self, pid, name=None, cover=None):
        person = self.person(pid)
        if cover is not None and self.state['assign'].get(cover, {}).get('person') != pid:
            raise ValueError('The cover must be a face of this person')

        def action():
            person = self.state['people'][pid]
            if name is not None:
                person['name'] = ' '.join(name.split())[:80]
            if cover is not None:
                person['cover'] = cover
        self._change('rename' if name is not None else 'cover', action)

    def favorite(self, kind, key, value):
        """kind: 'people' or 'photos'. A light mark, so it neither uses up nor is lost by Undo."""
        with self.lock:
            self.person(key) if kind == 'people' else self.photo(key)
            for state in (self.state, self.previous[1] if self.previous else None):
                if state and key in state[kind]:
                    state[kind][key]['favorite'] = value
            self.save()

    def merge(self, target, sources):
        sources = [s for s in dict.fromkeys(sources) if s != target]
        for pid in (target, *sources):
            self.person(pid)
        if not sources:
            raise ValueError('Choose at least two people')

        def action():
            keep = self.state['people'][target]
            for fid, a in self.state['assign'].items():
                if a['person'] in sources or a['person'] == target:
                    self._set(fid, target, True)     # the user states that all of these are one person
            for pid in sources:
                keep['name'] = keep['name'] or self.state['people'][pid]['name']
                keep['favorite'] = keep.get('favorite', False) or self.state['people'][pid].get('favorite', False)
            self.state['unsure'] = [[target if x in sources else x for x in pair] for pair in self.state['unsure']]
            self.state['unsure'] = [pair for pair in self.state['unsure'] if pair[0] != pair[1]]
            self._allow(f for f, a in self.state['assign'].items() if a['person'] == target)
        self._change('merge', action)

    def assign(self, faces, person=None, new=False, name=''):
        """Move faces to a person, to a new person (a split) or, with neither, out of every group."""
        faces = list(dict.fromkeys(faces))
        if not faces:
            raise ValueError('Choose at least one face')
        for fid in faces:
            self.face(fid)
        if person:
            self.person(person)

        def action():
            groups = self.members()
            target = self._new_person(' '.join(name.split())[:80]) if new else person
            for fid in faces:
                old = self.state['assign'][fid]['person']
                if old and old != target:
                    self._keep_apart(fid, [f for f in groups[old] if f not in faces])
                self._set(fid, target, True)
            if target:
                self._allow([*groups.get(target, []), *faces])
            return target
        return self._change('split' if new else 'move' if person else 'remove', action)

    # ------------------------------------------------------------------ "Is this the same person?"
    def review(self):
        """Questions, closest first. Distances are squared Euclidean, as everywhere in the project."""
        with self.lock:
            assign, faces = self.state['assign'], self.state['faces']
            groups = self.members()
            closed = {tuple(p) for p in self.state['unsure']}
            ids = [f for f in faces if f in self.vectors]
            if not ids:
                return []
            X = np.stack([self.vectors[f] for f in ids])
            place = {f: i for i, f in enumerate(ids)}
            index = {p: np.array([place[f] for f in fs]) for p, fs in groups.items() if fs}
            questions, asked = [], set()
            for fid in ids:
                a = assign[fid]
                if a['manual']:
                    continue
                d = np.maximum(0, ((X - X[place[fid]]) ** 2).sum(1))
                pid = a['person']
                if pid:
                    others = index[pid][index[pid] != place[fid]]
                    if not len(others) or (fid, pid) in closed:
                        continue
                    near = others[d[others].argmin()]
                    if d[near] <= STRICT or ids[near] in asked:
                        continue
                    asked.add(fid)
                    kind = 'grouped'
                else:
                    options = []
                    for p, members in index.items():
                        if (fid, p) in closed or self._barred(fid, groups[p]) or any(faces[f]['photo'] == faces[fid]['photo'] for f in groups[p]):
                            continue
                        options.append((d[members].min(), p, members[d[members].argmin()]))
                    if not options:
                        continue
                    best, pid, near = min(options)
                    if best > VERIFICATION:
                        continue
                    kind = 'ungrouped'
                questions.append(dict(face=fid, person=pid, kind=kind, nearest=ids[near],
                                      distance=round(float(d[near]), 3)))
            questions += self._split_people(ids, X, index, groups, closed)
            order = ['people', 'ungrouped', 'grouped']
            return sorted(questions, key=lambda q: (order.index(q['kind']), q['distance']))

    def _split_people(self, ids, X, index, groups, closed):
        """Two groups whose closest faces pass the verification threshold but were not grouped together."""
        order = sorted(index, key=lambda p: self.state['people'][p]['number'])
        if len(order) < 2:
            return []
        rows = np.concatenate([index[p] for p in order])
        starts = np.cumsum([0] + [len(index[p]) for p in order[:-1]])
        near = np.maximum(0, 2 - 2 * X[rows] @ X[rows].T)
        closest = np.minimum.reduceat(np.minimum.reduceat(near, starts, axis=0), starts, axis=1)
        found = []
        for i, j in zip(*np.nonzero(np.triu(closest <= VERIFICATION, 1))):
            a, b = order[i], order[j]
            photos = [{self.state['faces'][f]['photo'] for f in groups[p]} for p in (a, b)]
            if ({(a, b), (b, a)} & closed or photos[0] & photos[1]
                    or any(self._barred(f, groups[b]) for f in groups[a])):
                continue
            # The group with a name, then the larger one, is the one that is kept
            keep, other = sorted((a, b), key=lambda p: (not self.state['people'][p]['name'], -len(groups[p])))
            d = near[np.ix_(np.isin(rows, index[other]), np.isin(rows, index[keep]))]
            x, y = np.unravel_index(d.argmin(), d.shape)
            pick = lambda p, k: ids[rows[np.isin(rows, index[p])][k]]
            found.append(dict(face=pick(other, x), other=other, person=keep, kind='people', nearest=pick(keep, y),
                              distance=round(float(closest[i, j]), 3)))
        return found

    def answer_people(self, other, pid, answer):
        """The question was about two whole groups."""
        self.person(other), self.person(pid)
        if other == pid:
            raise ValueError('Choose two people')
        if answer == 'same':
            return self.merge(pid, [other])

        def action():
            if answer == 'different':
                groups = self.members()
                for fid in groups[other]:
                    self._keep_apart(fid, groups[pid])
            elif answer == 'unsure':
                self.state['unsure'].append([other, pid])
            else:
                raise ValueError('Unknown answer')
        self._change('review', action)

    def answer(self, fid, pid, answer, to=None):
        self.face(fid), self.person(pid)
        if to:
            self.person(to)
        if answer == 'assign':
            if not to:
                raise ValueError('Choose a person')
            return self.assign([fid], to)

        def action():
            if answer == 'same':
                self._set(fid, pid, True)
                self._allow([fid, *self.members()[pid]])
                pair = [f for f, a in self.state['assign'].items() if a['person'] == pid]
                if len(pair) == 2:       # confirming one of two faces confirms the pair
                    for f in pair:
                        self._set(f, pid, True)
            elif answer == 'different':
                self._keep_apart(fid, self.members()[pid])
                if self.state['assign'][fid]['person'] == pid:
                    self._set(fid, None, False)
            elif answer == 'unsure':
                self.state['unsure'].append([fid, pid])
            else:
                raise ValueError('Unknown answer')
        self._change('review', action)

    def revisit(self):
        self._change('revisit', lambda: self.state.update(unsure=[]))

    # ------------------------------------------------------------------ what the interface shows
    def view(self):
        with self.lock:
            s = self.state
            groups = self.members()
            by_photo = {}
            for fid, f in s['faces'].items():
                p = s['photos'][f['photo']]
                x1, y1, x2, y2 = f['box']
                by_photo.setdefault(f['photo'], []).append(dict(
                    id=fid, person=s['assign'][fid]['person'], manual=s['assign'][fid]['manual'],
                    box=[x1 / p['width'], y1 / p['height'], x2 / p['width'], y2 / p['height']]))

            def cover(faces):    # a portrait if there is one, otherwise the largest face in the least crowded photo
                return min(faces, key=lambda f: (len(by_photo[s['faces'][f]['photo']]),
                                                 s['faces'][f]['box'][0] - s['faces'][f]['box'][2]))
            return dict(
                photos=[dict(id=i, name=p['name'], width=p['width'], height=p['height'], date=p['date'] or p['added'], dated=bool(p['date']),
                             added=p['added'], processed=p['processed'], failed=bool(p['error']),
                             favorite=p.get('favorite', False),
                             faces=by_photo.get(i, [])) for i, p in s['photos'].items()],
                people=[dict(id=i, number=p['number'], name=p['name'], favorite=p.get('favorite', False), cover=p['cover'] or cover(groups[i]),
                             faces=groups[i]) for i, p in s['people'].items()],
                review=len(self.review()), unsure=len(s['unsure']),
                undo=self.previous[0] if self.previous else None)
