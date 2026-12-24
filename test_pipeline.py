from unittest import TestCase
from tempfile import TemporaryDirectory
from pathlib import Path
import numpy as np
from PIL import Image
import pandas as pd
from src.components import Detection,create
from src.clustering import Strict,Balanced
from src.organizer import organize,group_labels
from src.evaluation import evaluate

class Stub:
    def detect(self,rgb):
        return [Detection((0,0,8,8),np.zeros((5,2)),.99) for _ in range(int(rgb[0,0,0]))]
    def align(self,rgb,face):
        return rgb
    def embed(self,batch):
        return np.eye(2)[[0,1,0,1][:len(batch)]]

class Extra:
    def cluster(self,vectors):
        return np.arange(len(vectors))

class Tests(TestCase):
    def test_plugin(self):
        plugin=create({'class':__name__+':Extra'})
        self.assertEqual(group_labels(plugin.cluster(np.eye(3)),3),['Unassigned']*3)

    def test_tiny(self):
        for method in (Strict(),Balanced()):
            for n in (0,1,2,3,10,20):
                self.assertEqual(len(method.cluster(np.eye(n))),n)
            self.assertEqual(len(set(method.cluster(np.ones((2,1))))),1)
        self.assertEqual(group_labels([-1,-1,0],3),['Unassigned']*3)

    def test_same_photo_review(self):
        with TemporaryDirectory() as tmp:
            f=Path(tmp)/'input'
            f.mkdir()
            Image.new('RGB',(16,16),(3,0,0)).save(f/'group.png')
            out=organize(dict(batch_size=8,modes={'strict':{}}),f,Path(tmp)/'out',
                         (Stub(),Stub(),Stub(),{'strict':Strict()}))
            alerts=pd.read_csv(out/'same_photo_review.csv')
            self.assertEqual(len(alerts),1)
            self.assertEqual(alerts.faces.iloc[0],'00001_01 00001_03')

    def test_workflow(self):
        with TemporaryDirectory() as tmp:
            f=Path(tmp)/'input'
            for name in ['a','b','c']:
                (f/name).mkdir(parents=True)
                Image.new('RGB',(16,16),(0 if name=='c' else 2,0,0)).save(f/name/'same.png')
            (f/'bad.jpg').write_bytes(b'bad')
            modes={'strict':Strict(),'balanced':Balanced()}
            out=organize(dict(batch_size=8,modes=dict.fromkeys(modes)),f,Path(tmp)/'out',(Stub(),Stub(),Stub(),modes))
            for mode in modes:
                self.assertEqual(len(list((out/mode).glob('Person_*/Identity.jpg'))),2)
                self.assertFalse((out/mode/'Unassigned'/'Identity.jpg').exists())
                self.assertEqual(len(list((out/mode).glob('*/*.png'))),4)
                for p in (out/mode).glob('*/*.png'):
                    self.assertEqual(p.read_bytes(),(f/'a/same.png').read_bytes())
            self.assertEqual(len(list((out/'no_faces').iterdir())),1)
            table=pd.read_csv(out/'faces.csv')
            table['identity']=['A','B','A','B']
            table.to_csv(out/'faces.csv',index=False)
            self.assertTrue((evaluate(out).F1==1).all())
