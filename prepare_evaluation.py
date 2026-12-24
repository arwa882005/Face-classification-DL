"""Prepares the LFW data that the notebook needs for the evaluation. You normally do NOT need to run this.

    python prepare_evaluation.py

For every LFW image: RetinaFace -> align -> Buffalo_L and Inception-ResNet V1 embeddings.
Everything is saved while it runs, so a stopped run continues where it stopped:
    data/cache/lfw_detections.json     landmarks found by RetinaFace
    data/cache/lfw_buffalo.npz         Buffalo_L embeddings
    data/cache/lfw_facenet.npz         Inception-ResNet V1 embeddings
    data/evaluation/lfw_pairs.csv      the official photo pairs (written last, when all is ready)
"""
import hashlib, json, tarfile, urllib.request
from types import SimpleNamespace

import cv2
import numpy as np
import pandas as pd
import torch
from facenet_pytorch import InceptionResnetV1
from PIL import Image

from src.arcface import ArcFace
from src.components import ROOT
from src.vision import FivePoint, Retina

CACHE = ROOT / "data" / "cache"
EVALUATION = ROOT / "data" / "evaluation"
FACENET_FILE = ROOT / "models" / "facenet" / "20180402-114759-vggface2.pt"
FACENET_HASH = "281cebca8662831adb987a874bdcb36e73f5b1c6dc5ee5878f305e985625d99b"


# ------------------------------------------------------------------ LFW: official pairs, 10 folds
def download(url, target, expected_hash):
    if not target.exists():
        print("Downloading", target.name)
        target.parent.mkdir(parents=True, exist_ok=True)
        part = target.with_name(target.name + ".part")      # an interrupted download is never mistaken for a full file
        urllib.request.urlretrieve(url, part)
        part.replace(target)
    if hashlib.sha256(target.read_bytes()).hexdigest() != expected_hash:
        raise ValueError(f"{target} is damaged: delete it and run again")


def lfw_pairs():
    folder = ROOT / "data" / "lfw"
    download("https://ndownloader.figshare.com/files/5976018", folder / "lfw.tgz",
             "055f7d9c632d7370e6fb4afc7468d40f970c34a80d4c6f50ffec63f5a8d536c0")
    download("https://ndownloader.figshare.com/files/5976006", folder / "pairs.txt",
             "ea42330c62c92989f9d7c03237ed5d591365e89b3e649747777b70e692dc1592")
    if not (folder / "lfw").is_dir():
        with tarfile.open(folder / "lfw.tgz") as archive:
            archive.extractall(folder, filter="data")
    path = lambda name, number: f"data/lfw/lfw/{name}/{name}_{int(number):04d}.jpg"
    pairs = []
    for position, line in enumerate((folder / "pairs.txt").read_text().splitlines()[1:]):
        parts = line.split()
        if len(parts) == 3:      # same person: name, photo i, photo j
            images = path(parts[0], parts[1]), path(parts[0], parts[2])
        else:                    # different people: name1, photo i, name2, photo j
            images = path(parts[0], parts[1]), path(parts[2], parts[3])
        pairs.append(dict(fold=position // 600, same_person=int(len(parts) == 3), photo_1=images[0], photo_2=images[1]))
    assert len(pairs) == 6000
    return pd.DataFrame(pairs)


# ------------------------------------------------------------------ RetinaFace landmarks
def load_rgb(path):
    return np.asarray(Image.open(ROOT / path).convert("RGB"))


def find_main_face(detector, rgb):
    # The face nearest to the image centre. If nothing is found at confidence 0.5, try once more at 0.1
    height, width = rgb.shape[:2]
    for how, threshold in (("detected", 0.5), ("retry_threshold_0.1", 0.1)):
        detector.threshold = threshold
        faces = detector.detect(rgb)
        if faces:
            centre = lambda face: np.hypot(face.box[0] + face.box[2] - width, face.box[1] + face.box[3] - height)
            best = min(faces, key=centre)
            return dict(how=how, size=[width, height], landmarks=best.landmarks.tolist(),
                        box=[int(v) for v in best.box], confidence=float(best.confidence))
    return dict(how="no_face", size=[width, height])


def detect_all(paths, detector):
    file = CACHE / "lfw_detections.json"
    found = json.loads(file.read_text()) if file.exists() else {}
    todo = [p for p in paths if p not in found]
    print(f"RetinaFace: {len(paths) - len(todo)} images already saved, {len(todo)} to do")
    for count, path in enumerate(todo, 1):
        found[path] = find_main_face(detector, load_rgb(path))
        if count % 500 == 0 or count == len(todo):
            file.write_text(json.dumps(found))
            print(f"  {count}/{len(todo)}", flush=True)
    return found


# ------------------------------------------------------------------ embeddings
def align(rgb, landmarks, size, aligner):
    if size == 112:
        return aligner.align(rgb, SimpleNamespace(landmarks=landmarks))
    matrix, _ = cv2.estimateAffinePartial2D(np.float32(landmarks), np.float32(aligner.template * size / 112))
    return cv2.warpAffine(rgb, matrix, (size, size), borderValue=0)


def load_facenet():
    if hashlib.sha256(FACENET_FILE.read_bytes()).hexdigest() != FACENET_HASH:
        raise ValueError("Unexpected Inception-ResNet weight file")
    weights = torch.load(FACENET_FILE, map_location="cpu", weights_only=False)
    model = InceptionResnetV1(pretrained=None)
    model.load_state_dict({k: v for k, v in weights.items() if not k.startswith("logits.")})
    return model.eval()


def embed_all(model_name, paths, detections, size, embed):
    file = CACHE / f"lfw_{model_name}.npz"
    known = {}
    if file.exists():
        saved = np.load(file)
        known = dict(zip(saved["paths"].tolist(), saved["vectors"]))
    todo = [p for p in paths if p not in known]
    print(f"{model_name}: {len(paths) - len(todo)} embeddings already saved, {len(todo)} to do")
    aligner = FivePoint()
    # If RetinaFace found no face, use the average landmark position, so that no official pair is dropped
    average = np.mean([np.array(d["landmarks"]) / d["size"] for d in detections.values() if "landmarks" in d], axis=0)
    for start in range(0, len(todo), 8):
        part = todo[start:start + 8]
        crops = []
        for path in part:
            d = detections[path]
            landmarks = np.float32(d["landmarks"]) if "landmarks" in d else np.float32(average * d["size"])
            crops.append(align(load_rgb(path), landmarks, size, aligner))
        known.update(zip(part, embed(np.stack(crops))))
        if (start // 8) % 125 == 124 or start + 8 >= len(todo):
            np.savez(file, paths=np.array(list(known)), vectors=np.stack(list(known.values())))
            print(f"  {min(start + 8, len(todo))}/{len(todo)}", flush=True)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    EVALUATION.mkdir(parents=True, exist_ok=True)
    config = json.loads((ROOT / "arcface.json").read_text(encoding="utf-8-sig"))

    pairs = lfw_pairs()
    paths = sorted(set(pairs.photo_1) | set(pairs.photo_2))
    detections = detect_all(paths, Retina(**config["detector"]["options"]))
    print("Images without a detected face:", sum(detections[p]["how"] == "no_face" for p in paths))

    buffalo = ArcFace(**config["embedder"]["options"])
    embed_all("buffalo", paths, detections, 112, buffalo.embed)

    facenet = load_facenet()

    def embed_facenet(crops):
        batch = (torch.from_numpy(crops).permute(0, 3, 1, 2).float() - 127.5) / 128
        with torch.no_grad():
            return torch.nn.functional.normalize(facenet(batch)).numpy()

    embed_all("facenet", paths, detections, 160, embed_facenet)

    pairs.to_csv(EVALUATION / "lfw_pairs.csv", index=False)      # last step: tells the notebook that all is ready
    print("Ready. Run the notebook.")


if __name__ == "__main__":
    main()
