"""An optional third strategy, enabled only through configuration."""
import numpy as np
from scipy.cluster.hierarchy import linkage, fcluster

class Complete:
    def __init__(self, cutoff=.35):
        self.cutoff=cutoff

    def cluster(self, vectors):
        if len(vectors)<2:
            return np.arange(len(vectors))
        return fcluster(linkage(vectors,method='complete'),np.sqrt(self.cutoff),criterion='distance')-1
