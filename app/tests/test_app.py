"""Fast tests with stand-in models. Run: python -m unittest app.tests.test_app"""
import io, tempfile, time, unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from fastapi.testclient import TestClient

from app.library import Library
from app.server import build
from src.components import Detection

HEADERS = {'host': 'testserver'}


def picture(*people, seed=0):
    """One 40x40 colour tile per face. The red channel says who it is."""
    image = Image.new('RGB', (40 * max(1, len(people)), 40), (0, 0, seed))
    for i, person in enumerate(people):
        image.paste((person * 10, 200, seed), (40 * i, 0, 40 * i + 40, 40))
    data = io.BytesIO()
    image.save(data, 'PNG')
    return data.getvalue()


class Stub:
    def detect(self, rgb):
        return [Detection((x, 0, x + 39, 39), np.zeros((5, 2)), .99)
                for x in range(0, rgb.shape[1], 40) if rgb[0, x, 1] == 200]

    def align(self, rgb, face):
        return rgb[:40, face.box[0]:face.box[0] + 40]

    def embed(self, batch):
        out = np.zeros((len(batch), 512), np.float32)
        for row, crop in zip(out, batch):
            who, seed = int(crop[0, 0, 0]) // 10, int(crop[0, 0, 2])
            row[who], row[100 + seed] = 1, .05
        return out / np.linalg.norm(out, axis=1, keepdims=True)


class Case(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.tmp.cleanup)
        self.open()

    def open(self):      # also used as "restart the app"
        self.app = build(Path(self.tmp.name) / 'library')
        # the real wrappers (progress, caches) and clustering around stand-in networks
        detector, _, embedder, modes = self.app.state.runner.components
        detector.model, embedder.model = Stub(), Stub()
        self.app.state.runner.components = detector, Stub(), embedder, modes
        self.web = TestClient(self.app)

    def add(self, name, data):
        return self.web.post('/api/photos', files={'file': (name, data)}).json()['status']

    def process(self):
        self.assertEqual(self.web.post('/api/process').status_code, 200)
        for _ in range(400):
            status = self.web.get('/api/status').json()
            if status['state'] in ('done', 'failed'):
                break
            time.sleep(.02)
        self.assertEqual(status['state'], 'done', status)
        self.app.state.runner.busy.acquire(timeout=5)
        self.app.state.runner.busy.release()
        return self.state()

    def state(self):
        return self.web.get('/api/state').json()

    def album(self):
        """Persons 1 and 2 share a photo; 3 appears once; one photo has no face."""
        for i, people in enumerate([(1, 2), (1,), (2,), (3,), ()]):
            self.assertEqual(self.add(f'{i}.png', picture(*people, seed=i)), 'added')
        return self.process()

    def groups(self, state=None):
        state = state or self.state()
        return sorted(sorted(p['faces']) for p in state['people'])


class Tests(Case):
    def test_import_and_group(self):
        s = self.album()
        self.assertEqual([len(g) for g in self.groups(s)], [2, 2])
        self.assertEqual(sorted(len(p['faces']) for p in s['photos']), [0, 1, 1, 1, 2])
        self.assertEqual((s['status']['done'], s['status']['total'], s['status']['faces']), (5, 5, 5))
        both = next(p for p in s['photos'] if len(p['faces']) == 2)
        self.assertEqual(len({f['person'] for f in both['faces']}), 2)

    def test_import_rejects(self):
        self.assertEqual(self.add('a.png', picture(1)), 'added')
        self.assertEqual(self.add('copy.png', picture(1)), 'duplicate')
        self.assertEqual(self.add('bad.jpg', b'not a picture'), 'unreadable')
        self.assertEqual(self.add('notes.txt', b'x'), 'unsupported')
        self.assertEqual(self.add('../../a.png', picture(1, seed=9)), 'added')
        inside = {p.name for p in (Path(self.tmp.name) / 'library/photos').iterdir()}
        self.assertEqual(inside, {'a.png', 'a (2).png'})
        self.assertFalse((Path(self.tmp.name) / 'a.png').exists())

    def test_empty_library(self):
        self.assertEqual(self.web.post('/api/process').status_code, 400)

    def test_corrections_survive_restart_and_import(self):
        s = self.album()
        one, two = [p['id'] for p in s['people']]
        self.web.patch(f'/api/people/{one}', json={'name': '  منى   Ali '})
        moved = s['people'][1]['faces'][0]
        split = self.web.post('/api/assign', json={'faces': [moved], 'new': True, 'name': 'New'}).json()['target']
        before = self.state()['people']
        self.open()
        self.assertEqual(self.state()['people'], before)
        self.add('later.png', picture(1, seed=20))
        s = self.process()
        people = {p['id']: p for p in s['people']}
        self.assertEqual(people[one]['name'], 'منى Ali')
        self.assertEqual(len(people[one]['faces']), 3)          # the new photo joined the known person
        self.assertEqual(people[split]['faces'], [moved])       # the correction was not undone
        self.assertNotIn(two, people)          # one untouched face is left, so it is no longer a group

    def test_merge_and_undo(self):
        s = self.album()
        one, two = [p['id'] for p in s['people']]
        s2 = self.web.post('/api/merge', json={'target': one, 'sources': [two]}).json()
        self.assertEqual(self.groups(s2), [sorted(sum(self.groups(s), []))])
        self.assertEqual(s2['undo'], 'merge')
        s3 = self.web.post('/api/undo').json()
        self.assertEqual((s3['people'], s3['undo']), (s['people'], None))
        self.assertEqual(self.web.post('/api/undo').status_code, 400)
        self.web.post('/api/merge', json={'target': one, 'sources': [two]})
        self.assertEqual(len(self.process()['people']), 1)      # clustering does not split it again

    def test_split_pair_stays_split(self):
        s = self.album()
        first, second = s['people'][0]['faces']
        self.web.post('/api/assign', json={'faces': [first], 'new': True})
        s = self.process()
        self.assertFalse(any({first, second} <= set(p['faces']) for p in s['people']))

    def test_processed_photos_are_not_computed_again(self):
        self.album()
        self.open()
        parts = self.app.state.runner.components
        parts[0].model = parts[2].model = None
        parts[0].load = parts[2].load = lambda: self.fail('the model was needed again')
        self.assertEqual(self.process()['status']['done'], 5)

    def test_removed_face_stays_out(self):
        s = self.album()
        face = s['people'][0]['faces'][0]
        self.web.post('/api/assign', json={'faces': [face]})
        s = self.process()
        self.assertFalse(any(face in p['faces'] for p in s['people']))

    def test_favorites(self):
        s = self.album()
        one, two = [p['id'] for p in s['people']]
        photo = s['photos'][0]['id']
        self.web.patch(f'/api/people/{one}', json={'name': 'A'})
        self.web.patch(f'/api/people/{two}', json={'favorite': True})
        self.web.patch(f'/api/photos/{photo}', json={'favorite': True})
        s = self.web.post('/api/undo').json()               # undoes the name, keeps the favorites
        self.assertEqual([(p['name'], p['favorite']) for p in s['people']], [('', False), ('', True)])
        self.open()                                         # restart
        s = self.process()
        self.assertEqual([p['id'] for p in s['photos'] if p['favorite']], [photo])
        s = self.web.post('/api/merge', json={'target': one, 'sources': [two]}).json()
        self.assertTrue(s['people'][0]['favorite'])
        self.assertEqual(self.web.patch('/api/photos/nope', json={'favorite': True}).status_code, 404)

    def files(self):
        root = Path(self.tmp.name) / 'library'
        return sorted(str(p.relative_to(root)) for p in root.rglob('*') if p.is_file() and 'runs' not in p.parts)

    def test_delete_and_undo(self):
        s = self.album()
        before = self.files()
        both = next(p['id'] for p in s['photos'] if len(p['faces']) == 2)
        s2 = self.web.post('/api/photos/delete', json={'photos': [both]}).json()
        self.assertEqual((len(s2['photos']), s2['people'], s2['undo']), (4, [], 'delete'))   # two lone faces are left
        self.assertEqual(self.web.get(f'/media/thumb/{both}').status_code, 404)
        s3 = self.web.post('/api/undo').json()
        self.assertEqual((s3['photos'], s3['people']), (s['photos'], s['people']))
        self.assertEqual(self.files(), before)
        self.assertEqual(self.web.post('/api/photos/delete', json={'photos': [both, 'nope']}).status_code, 404)
        self.assertEqual(self.files(), before)

    def test_deleted_photos_leave_nothing_behind(self):
        s = self.album()
        both = next(p for p in s['photos'] if len(p['faces']) == 2)
        detector, _, embedder, _ = self.app.state.runner.components
        root = Path(self.tmp.name) / 'library'
        self.assertEqual((len(detector.known), len(embedder.known)), (5, 5))
        self.web.post('/api/photos/delete', json={'photos': [both['id']]})
        self.add('new.png', picture(4, seed=30))        # the next change ends the time in which Undo is possible
        self.assertFalse(any(both['id'] in f for f in self.files()))
        self.assertEqual(list((root / 'trash').iterdir()), [])
        self.assertFalse((root / 'runs').exists())
        self.assertEqual((len(detector.known), len(embedder.known)), (4, 3))
        self.assertEqual(len(self.app.state.library.vectors), 3)
        self.assertEqual(self.add('again.png', picture(1, 2, seed=0)), 'added')
        self.assertEqual([len(g) for g in self.groups(self.process())], [2, 2])
        self.web.post('/api/photos/delete', json={'photos': [p['id'] for p in self.state()['photos']]})
        self.assertEqual(self.web.post('/api/process').status_code, 400)
        self.open()                                     # and so does a restart
        self.assertEqual([f for f in self.files() if 'webp' in f or 'png' in f], [])
        self.assertEqual(self.state()['photos'], [])

    def test_no_delete_while_processing(self):
        s = self.album()
        self.app.state.runner.busy.acquire()
        self.assertEqual(self.web.post('/api/photos/delete', json={'photos': [s['photos'][0]['id']]}).status_code, 409)
        self.app.state.runner.busy.release()
        self.assertEqual(len(self.state()['photos']), 5)

    def test_bad_requests_change_nothing(self):
        s = self.album()
        one = s['people'][0]['id']
        for call in (('/api/assign', {'faces': ['nope'], 'person': one}), ('/api/assign', {'faces': []}),
                     ('/api/merge', {'target': one, 'sources': [one]}), ('/api/merge', {'target': one, 'sources': ['p99']}),
                     ('/api/review', {'face': 'x', 'person': one, 'answer': 'same'})):
            self.assertIn(self.web.post(call[0], json=call[1]).status_code, (400, 404, 422), call)
        self.assertEqual(self.state()['people'], s['people'])
        self.assertEqual(self.web.get('/media/original/..%2Flibrary.json').status_code, 404)
        self.assertEqual(self.web.get('/api/state', headers={'origin': 'http://evil.example'}).status_code, 403)
        self.assertEqual(self.web.get('/api/state', headers={'host': 'evil.example'}).status_code, 403)

    def test_face_pictures_requested_together(self):
        s = self.album()
        faces = [f['id'] for p in s['photos'] for f in p['faces']]
        folder = Path(self.tmp.name) / 'library/cache/face'
        self.assertEqual({p.stem for p in folder.iterdir()}, set(faces))      # ready when the run ends
        for picture_file in folder.iterdir():
            picture_file.unlink()
        with ThreadPoolExecutor(8) as pool:
            answers = list(pool.map(lambda f: self.web.get(f'/media/face/{f}'), faces * 6))
        for answer in answers:
            self.assertEqual(answer.status_code, 200)
            Image.open(io.BytesIO(answer.content)).load()

    def test_no_paths_or_vectors_exposed(self):
        self.album()
        text = self.web.get('/api/state').text + self.web.get('/api/review').text
        self.assertNotIn(Path(self.tmp.name).name, text)
        self.assertNotIn('vector', text)


class ReviewTests(unittest.TestCase):
    """Exact distances: unit vectors at chosen angles in a plane."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.tmp.cleanup)
        self.lib = Library(self.tmp.name)

    def run_with(self, faces):
        """faces: (photo number, squared distance from the zero direction, cluster)"""
        rows, vectors, photos = [], [], {}
        for n, (photo, d, cluster) in enumerate(faces):
            pid = f'ph{photo}'
            photos[pid] = ''
            self.lib.state['photos'].setdefault(pid, dict(file=pid, name=pid, width=100, height=100, date=None,
                                                          added='', processed=False, error=''))
            angle = np.arccos(1 - d / 2)
            v = np.zeros(512)
            v[:2] = np.cos(angle), np.sin(angle)
            rows.append(dict(photo=pid, box=(n, 0, n + 9, 9), confidence=.9, cluster=cluster))
            vectors.append(v)
        self.lib.apply_run(rows, np.array(vectors), photos)
        return list(self.lib.state['faces'])

    def test_ungrouped_question(self):
        ids = self.run_with([(1, 0, 'A'), (2, 0, 'A'), (3, 1.3, None), (4, 1.6, None), (1, 1.2, None)])
        q = self.lib.review()
        # 1.6 is above the verification threshold; the last face shares photo 1 with the person
        self.assertEqual([(x['face'], x['kind'], x['distance']) for x in q], [(ids[2], 'ungrouped', 1.3)])
        pid = q[0]['person']
        self.lib.answer(ids[2], pid, 'unsure')
        self.assertEqual(self.lib.review(), [])
        self.lib.revisit()
        self.lib.answer(ids[2], pid, 'different')
        self.assertEqual(self.lib.review(), [])
        self.run_with([(1, 0, 'A'), (2, 0, 'A'), (3, 1.3, 'A'), (4, 1.6, None), (1, 1.2, None)])
        self.assertIsNone(self.lib.state['assign'][ids[2]]['person'])    # a rejected match does not come back
        self.assertEqual(self.lib.review(), [])

    def test_loose_pair_is_asked_once(self):
        ids = self.run_with([(1, 0, 'A'), (2, 1.0, 'A')])
        q = self.lib.review()
        self.assertEqual([(x['kind'], x['distance']) for x in q], [('grouped', 1.0)])
        self.lib.answer(q[0]['face'], q[0]['person'], 'same')
        self.assertEqual(self.lib.review(), [])
        self.lib.undo()
        self.lib.answer(q[0]['face'], q[0]['person'], 'different')
        self.assertEqual(self.lib.state['people'], {})
        self.assertEqual(self.lib.review(), [])
        self.run_with([(1, 0, 'A'), (2, 1.0, 'A')])
        self.assertEqual((self.lib.state['people'], self.lib.review()), ({}, []))    # not grouped or asked again
        self.assertEqual(len(ids), 2)

    def test_two_groups_of_one_person(self):
        faces = [(1, 0, 'A'), (2, 0, 'A'), (3, 0, 'A'), (4, .7, 'B'), (5, .7, 'B'), (6, 4, 'C'), (7, 4, 'C')]
        self.run_with(faces)
        q = self.lib.review()
        self.assertEqual([(x['kind'], x['person'], x['other'], x['distance']) for x in q], [('people', 'p1', 'p2', .7)])
        self.lib.answer_people('p2', 'p1', 'unsure')
        self.assertEqual(self.lib.review(), [])
        self.lib.revisit()
        self.lib.answer_people('p2', 'p1', 'different')
        self.run_with(faces)
        self.assertEqual((self.lib.review(), len(self.lib.state['people'])), ([], 3))
        self.lib.merge('p1', ['p2'])            # the user may still change their mind
        self.assertEqual(self.lib.state['apart'], {})
        self.run_with(faces)
        self.assertEqual(len(self.lib.members()['p1']), 5)

    def test_groups_in_one_photo_are_not_suggested(self):
        self.run_with([(1, 0, 'A'), (2, 0, 'A'), (1, .7, 'B'), (4, .7, 'B')])
        self.assertEqual(self.lib.review(), [])

    def test_close_group_needs_no_question(self):
        self.run_with([(1, 0, 'A'), (2, .3, 'A'), (3, .6, 'A')])
        self.assertEqual(self.lib.review(), [])


if __name__ == '__main__':
    unittest.main()
