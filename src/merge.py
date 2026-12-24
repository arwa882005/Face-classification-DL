"""Single-pass cluster merging for normalized ArcFace embeddings."""
import numpy as np
from scipy.spatial.distance import cdist

class MutualMerge:
    def __init__(self,center=.40,median=.90,maximum=1.30):
        self.center,self.median,self.maximum=center,median,maximum

    def merge(self,X,groups,photos):
        groups=np.asarray(groups,dtype=object)
        photos=np.asarray(photos)
        if len(X)!=len(groups) or len(X)!=len(photos) or not np.allclose(np.linalg.norm(X,axis=1),1,atol=.001):
            raise ValueError('Check embedding alignment and normalization')
        result=groups.copy()
        ids=sorted(set(groups)-{'Unassigned'})
        if len(ids)<2: return result,[]
        ix=[np.flatnonzero(groups==g) for g in ids]
        means=np.stack([X[i].mean(0) for i in ix])
        means/=np.maximum(np.linalg.norm(means,axis=1,keepdims=True),1e-9)
        d=cdist(means,means,'sqeuclidean')
        np.fill_diagonal(d,np.inf)
        nn=d.argmin(1)
        log=[]
        for i,j in enumerate(nn):
            if i>=j or nn[j]!=i: continue
            a,b=ix[i],ix[j]
            cross=cdist(X[a],X[b],'sqeuclidean')
            shared=set(photos[a])&set(photos[b])
            checks={'shared_photo':bool(shared),'too_small':min(len(a),len(b))<2,
                    'ambiguous':any(np.isclose(d[k],d[i,j]).sum()>1 for k in (i,j)),
                    'centroid':d[i,j]>self.center,'median':np.median(cross)>self.median,
                    'maximum':cross.max()>self.maximum}
            failures=[reason for reason,fail in checks.items() if fail]
            if not failures: result[b]=ids[i]
            log.append(dict(keep=ids[i],candidate=ids[j],left=len(a),right=len(b),
                            center=d[i,j],median=np.median(cross),maximum=cross.max(),
                            shared_photos=len(shared),decision='blocked' if failures else 'merged',
                            reason=', '.join(failures)))
        return result,log
