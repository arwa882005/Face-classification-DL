"""InsightFace buffalo_l recognition adapter for non-commercial research."""
import numpy as np
from .components import ROOT

class ArcFace:
    def __init__(self, checkpoint):
        import onnxruntime as ort
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        self.session = ort.InferenceSession(str(ROOT / checkpoint), options,
                                            providers=['CPUExecutionProvider'])
        self.input = self.session.get_inputs()[0]
        if self.input.shape[1:] != [3,112,112]:
            raise ValueError(self.input.shape)

    def embed(self, rgb_batch):
        # The existing aligner already supplies RGB. This checkpoint expects NCHW.
        x = (rgb_batch.astype(np.float32) - 127.5) / 127.5
        x = np.ascontiguousarray(x.transpose(0,3,1,2))
        chunks = [x] if self.session.get_outputs()[0].shape[0] != 1 and not isinstance(self.input.shape[0],int) else np.split(x,len(x))
        y = np.concatenate([self.session.run(None,{self.input.name:a})[0] for a in chunks])
        norms = np.linalg.norm(y,axis=1,keepdims=True)
        if y.shape != (len(x),512) or not np.isfinite(y).all() or np.any(norms<1e-8):
            raise ValueError('Invalid ArcFace output')
        return y / norms
