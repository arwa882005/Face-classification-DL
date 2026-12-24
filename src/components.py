"""Component contracts. Paths in configuration are relative to Experiment_11."""
from dataclasses import dataclass
from importlib import import_module
from pathlib import Path
from typing import Protocol
import numpy as np

ROOT = Path(__file__).resolve().parents[1]

@dataclass
class Detection:
    box: tuple[int,int,int,int]
    landmarks: np.ndarray
    confidence: float

class Detector(Protocol):
    def detect(self, rgb: np.ndarray) -> list[Detection]: ...

class Aligner(Protocol):
    def align(self, rgb: np.ndarray, face: Detection) -> np.ndarray: ...

class Embedder(Protocol):
    def embed(self, rgb_batch: np.ndarray) -> np.ndarray: ...

class Clusterer(Protocol):
    def cluster(self, vectors: np.ndarray) -> np.ndarray: ...

def create(spec):
    module, name = spec["class"].split(":")
    return getattr(import_module(module), name)(**spec.get("options", {}))
