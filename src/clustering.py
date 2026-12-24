"""Experiment 10 distances, Chinese Whispers and guarded cleaning. No labels needed."""
import numpy as np
import pandas as pd
from scipy.cluster.hierarchy import linkage, fcluster
from scipy.spatial.distance import pdist, squareform
from scipy.sparse import csr_matrix

def whispers(n,a,b,w,seed=42):
    adj=[[] for _ in range(n)]
    for i,j,v in zip(a,b,w):
        adj[i].append((j,v))
        adj[j].append((i,v))
    labels=list(range(n))
    rng=np.random.default_rng(seed)
    for _ in range(15):
        changed=0
        for i in rng.permutation(n):
            votes={}
            for j,v in adj[i]:
                c=labels[j]
                votes[c]=votes.get(c,0.)+v
            if not votes: continue
            best=max(votes,key=votes.get)
            if votes[best]>votes.get(labels[i],0.):
                labels[i]=best
                changed+=1
        if not changed: break
    return np.unique(labels,return_inverse=True)[1]


def isolate(z,flag):
    return np.unique(np.where(flag,len(z)+np.arange(len(z)),z),return_inverse=True)[1]
def evidence(X,z,D,nn):
    n=len(z)
    count=np.bincount(z)
    size=count[z]
    sums=np.zeros((len(count),X.shape[1]))
    np.add.at(sums,z,X)
    def unit(A): return A/np.maximum(np.linalg.norm(A,axis=1,keepdims=True),1e-12)
    other=unit(sums[z]-X)
    loo=((X-other)**2).sum(1)
    centers=unit(sums)
    rival=np.full(n,np.inf)
    for start in range(0,n,256):
        ix=np.arange(start,min(n,start+256))
        dist=np.maximum(0,2-2*X[ix]@centers.T)
        dist[:,count<2]=np.inf
        dist[np.arange(len(ix)),z[ix]]=np.inf
        rival[ix]=dist.min(1)
    radius=np.zeros(n);med=np.zeros(n);mad=np.zeros(n)
    for group in np.flatnonzero(count>=2):
        ix=np.flatnonzero(z==group)
        block=D[np.ix_(ix,ix)]
        np.fill_diagonal(block,0)
        radius[ix]=block[:,block.sum(1).argmin()]
        med[ix]=np.median(block[~np.eye(len(ix),dtype=bool)].reshape(len(ix),-1),axis=1)
        if len(ix)>=5:
            delta=loo[ix]-np.median(loo[ix])
            mad[ix]=.6745*delta/max(np.median(abs(delta)),1e-6)
    k=np.clip(size-1,1,nn.shape[1])
    agree=((z[nn[:,:10]]==z[:,None])&(np.arange(nn.shape[1])<k[:,None])).sum(1)/k
    return pd.DataFrame(dict(size=size,loo=loo,medoid=radius,median=med,agreement=agree,
                             robust_z=mad,margin=rival-loo))
# Presets: maximum LOO, medoid, median, minimum agreement, maximum robust z,
# minimum margin and maximum distance for pairs.
rules={'light':(.55,.70,.72,.20,3.5,-.10,.45),
       'medium':(.43,.57,.60,.35,2.5,-.03,.35),
       'strict':(.34,.46,.50,.50,2.,.02,.28),
       'extra':(.27,.38,.42,.65,1.5,.06,.22)}
def clean(z,f,preset,votes,guard):
    a,b,c,d,e,h,pair=rules[preset]
    strikes=np.array([f.loo>a,f.medoid>b,f['median']>c,f.agreement<d,
                      f.robust_z>e,f.margin<h]).sum(0)
    flag=((f['size'].values>=3)&(strikes>=votes))|((f['size'].values==2)&(f['median'].values>pair))

    if guard:
        protect=(f.agreement.values>=.8)&(f.margin.values>=.05)&(f.loo.values<=.55)
        # Keep a disputed pair together only if both endpoints are protected.
        pairmask=f['size'].values==2
        protect[pairmask]=(np.bincount(z,weights=protect)[z]==2)[pairmask]
        flag &= ~protect
    return isolate(z,flag),flag,strikes

def neighbors(D,k):
    k=min(k,len(D)-1)
    nn=np.empty((len(D),k),dtype=int)
    for i,row in enumerate(D):
        j=np.argpartition(row,k-1)[:k]
        nn[i]=j[np.argsort(row[j])]
    return nn

class Strict:
    def __init__(self,k=20,cutoff=.20,scale=.12,seed=42):
        self.k,self.cutoff,self.scale,self.seed=k,cutoff,scale,seed

    def cluster(self,vectors):
        n=len(vectors)
        if n<2: return np.arange(n)
        D=squareform(pdist(vectors)).astype('float32')
        np.square(D,out=D)
        np.fill_diagonal(D,np.inf)
        nn=neighbors(D,self.k)
        a=np.repeat(np.arange(n),nn.shape[1])
        g=csr_matrix((np.ones(len(a),bool),(a,nn.ravel())),shape=D.shape)
        i,j=g.multiply(g.T).nonzero()
        ok=(i<j)&(D[i,j]<=self.cutoff)
        return whispers(n,i[ok],j[ok],np.exp(-D[i[ok],j[ok]]/self.scale),self.seed)

class Balanced:
    def __init__(self,cutoff=.59,preset='medium',votes=2,guard=True):
        self.cutoff,self.preset,self.votes,self.guard=cutoff,preset,votes,guard

    def cluster(self,vectors):
        if len(vectors)<2: return np.arange(len(vectors))
        X=np.asarray(vectors,dtype=float)
        d=pdist(X)
        z=fcluster(linkage(d,method='average'),np.sqrt(self.cutoff),criterion='distance')-1
        D=squareform(d).astype('float32')
        np.square(D,out=D)
        np.fill_diagonal(D,np.inf)
        f=evidence(X,z,D,neighbors(D,10))
        return clean(z,f,self.preset,self.votes,self.guard)[0]
