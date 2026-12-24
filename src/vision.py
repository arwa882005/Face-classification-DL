"""RetinaFace detector and five-point face aligner."""
import os
import numpy as np
from .components import ROOT, Detection

os.environ.setdefault("TF_USE_LEGACY_KERAS","1")
os.environ["DEEPFACE_HOME"] = str(ROOT/"models")

class Retina:
    def __init__(self, threshold=.5, max_side=1600):
        weights = ROOT/"models/.deepface/weights/retinaface.h5"
        if not weights.is_file():
            raise FileNotFoundError(weights)
        from retinaface import RetinaFace
        self.api = RetinaFace
        self.model = RetinaFace.build_model()
        self.threshold, self.max_side = threshold, max_side

    def detect(self, rgb):
        import cv2
        h,w = rgb.shape[:2]
        ratio = min(1.,self.max_side/max(h,w))
        small = cv2.resize(rgb,(max(1,round(w*ratio)),max(1,round(h*ratio))),interpolation=cv2.INTER_AREA)
        factor = np.array([w/small.shape[1],h/small.shape[0]])
        found = self.api.detect_faces(cv2.cvtColor(small,cv2.COLOR_RGB2BGR),
            threshold=self.threshold,model=self.model,allow_upscaling=False)
        faces=[]
        for item in (found.values() if isinstance(found,dict) else []):
            keys=("right_eye","left_eye","nose","mouth_right","mouth_left")
            landmarks=np.asarray([item["landmarks"][k] for k in keys])*factor
            box=np.rint(np.array(item["facial_area"])*np.tile(factor,2)).astype(int)
            box=np.clip(box,0,[w-1,h-1,w-1,h-1])
            faces.append(Detection(tuple(map(int,box)),landmarks,float(item["score"])))
        return sorted(faces,key=lambda f:f.box)

class FivePoint:
    template=np.float32([[38.2946,51.6963],[73.5318,51.5014],[56.0252,71.7366],
                         [41.5493,92.3655],[70.7299,92.2041]])
    def align(self,rgb,face):
        import cv2
        M,_=cv2.estimateAffinePartial2D(np.float32(face.landmarks),self.template)
        if M is None or not np.isfinite(M).all():
            raise ValueError("Unusable facial landmarks")
        return cv2.warpAffine(rgb,M,(112,112),borderValue=0)
