# Face Organizer | Recognition system specification
**Version 1.0 — selected recognition baseline**  
Prepared for Eiad Essam | 19 December 2026

## 1. Scope and decision
Freeze the existing trained face recognition model and the RetinaFace detection/alignment implementation. Build the inference subsystem now; defer identity clustering and automatic folder assignment. No retraining is required for this integration. The recognition thresholds are calibrated development settings, not independently validated production guarantees.

## 2. Selected models
| Component | Selected configuration |
|---|---|
| Detector | Pretrained RetinaFace, `retina-face` Python package |
| Detector confidence cutoff | 0.50; `allow_upscaling=False` to match LFW evaluation |
| Alignment | Five landmarks, partial affine transform to 112 × 112 RGB |
| Recognition | Shared ResNet-50 encoder trained with Triplet Loss |
| Initialization / training | ImageNet initialization; CASIA-WebFace; 12 epochs |
| Training settings | 128-dimensional L2-normalized embeddings; squared L2 triplet margin 0.20; Adam; batch 128 (32 identities × 4 images) |
| Inference | Keras 3 model, `compile=False`; no training or optimizer needed |
| Recognition metric | Squared Euclidean distance, range 0–4 for unit vectors |

RetinaFace detects and localizes faces; it does not determine identity. The ResNet-50 encoder produces embeddings rather than names or probabilities. The comparator converts embedding distances into candidate match decisions. The same encoder is applied to both faces.

## 3. Evidence and selected thresholds
CASIA identity-disjoint validation accuracy: 89.37%, AUC 95.75%. LFW 10-fold verification (6,000 pairs): accuracy 93.58% ± 1.00 percentage point, F1 93.54%, AUC 98.40%, TAR at FAR 1% 75.50%. LFW reported detection rate: 100%; this measures detection availability, not perfect alignment. Potential identity overlap with CASIA has not been ruled out.

| Squared L2 cutoff | LFW calibration accuracy | Precision | Recall | FAR |
|---:|---:|---:|---:|---:|
| 0.970 | 93.65% | 94.25% | 92.97% | 5.67% |
| 0.760 | 90.42% | 97.64% | 82.83% | 2.00% |
| 0.655 | 86.98% | 98.73% | 74.93% | 0.97% |
| 0.590 | 83.80% | 99.27% | 68.10% | 0.50% |
| 1.340747 (old CASIA) | 88.73% | 82.21% | 98.87% | 21.40% |

Use 0.970 for ordinary binary pair verification when needed. For the main photo organizer use the saved conservative policy: d² ≤ 0.760 = candidate match; 0.760 < d² ≤ 0.970 = uncertain; d² > 0.970 = reject direct match. A candidate match is not a guaranteed identity or permission to merge folders. The calibration statistics are measured on the same LFW pairs used to choose thresholds; the 93.58% cross-validation accuracy is a separate benchmark. Do not reuse recognition cutoffs as clustering cutoffs.

## 4. Files and deployment
Confirmed by the user's Google Drive directory listing:

```text
/content/gdrive/MyDrive/FaceOrganizer/models/siamese/
  resnet50_triplet_best.keras   # selected model
  threshold_config.json       # recognition settings
  resnet50_triplet_last.keras  # backup
  resnet50_triplet_state.json  # training state
```

Download/copy the best `.keras` file and `threshold_config.json` from Drive to the local application, e.g. `models/siamese/`. Do not copy training checkpoints into the runtime unless needed. The report does not contain the model binaries. The threshold is external to the neural network; do not alter the weights to change it. RetinaFace is loaded by `RetinaFace.build_model()` as in the evaluated notebook. Its exact weight cache path, weight checksum and package version have not been verified. Before distribution, record the working environment's versions and detector weight hash, check its license and ensure the same detector artifact is available offline if needed. Do not substitute an arbitrary `.h5` file.

## 5. Main system architecture
Original photos → image decoding → RetinaFace (all detected faces) → landmark alignment → RGB 112 × 112 → ResNet-50 preprocessing → trained encoder → 128-D unit vectors → face records + comparator → later clustering module.

The LFW notebook selected one central face per benchmark image. The application must instead process every valid detected face, preserve the source photo ID and bounding box, and avoid center-crop fallback when no face is found. Store such photos as no-face or review cases. Failed alignment and invalid images must be recorded, not silently converted into embeddings. Keep original photos unchanged.

Suggested project layout:
```text
FaceOrganizer/
  models/siamese/resnet50_triplet_best.keras
  models/siamese/threshold_config.json
  src/recognition.py
  src/pipeline.py
  data/input/
  data/output/face_records.jsonl
  data/output/embeddings.npy
  requirements.txt
  tests/
```
For a first prototype use a Python backend/local batch script. A user interface, database and clustering can be connected later. Use a fresh virtual environment and the same TensorFlow/Keras/RetinaFace/OpenCV versions as the working Colab. Capture them using `python -m pip freeze` in the tested runtime; do not assume latest versions are compatible. The LFW notebook sets `TF_USE_LEGACY_KERAS=1` before TensorFlow imports, uses matching `tf-keras` for RetinaFace and standalone Keras 3 for the recognition model. Python 3.14 compatibility has not been established; reproduce the working Colab Python version first.

## 6. Reference implementation (recognition.py)
This is a proposed integration starter, not a tested production module. It mirrors the evaluated alignment and preprocessing while handling all faces. Run in a fresh process, with compatible packages installed.

```python
import os
os.environ['TF_USE_LEGACY_KERAS'] = '1'
import json
from pathlib import Path
import cv2
import numpy as np
import keras
from retinaface import RetinaFace
from keras.applications.resnet50 import preprocess_input

ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = ROOT / 'models' / 'siamese'
with (MODEL_DIR / 'threshold_config.json').open() as f:
    config = json.load(f)
assert config['distance_metric'] == 'squared_euclidean'
assert config['embedding_dimension'] == 128
LOW = float(config['provisional_system_threshold'])
HIGH = float(config['uncertain_upper_threshold'])
assert 0 <= LOW <= HIGH <= 4
encoder = keras.models.load_model(
    MODEL_DIR / config['model'], compile=False)
assert encoder.input_shape[1:] == (112, 112, 3)
assert encoder.output_shape[-1] == 128
detector = RetinaFace.build_model()
TEMPLATE = np.array([
    [38.2946, 51.6963], [73.5318, 51.5014],
    [56.0252, 71.7366], [41.5493, 92.3655],
    [70.7299, 92.2041]], dtype=np.float32)
KEYS = ['right_eye', 'left_eye', 'nose',
        'mouth_right', 'mouth_left']

def extract_faces(path):
    img = cv2.imread(str(path))
    if img is None:
        raise ValueError(f'Unreadable image: {path}')
    found = RetinaFace.detect_faces(
        img, threshold=0.50, model=detector,
        allow_upscaling=False)
    records, crops, failures = [], [], []
    if not isinstance(found, dict):
        return records, failures
    for i, face in enumerate(found.values()):
        try:
            src = np.array([face['landmarks'][k] for k in KEYS],
                           dtype=np.float32)
            if src.shape != (5, 2) or not np.isfinite(src).all():
                raise ValueError('Invalid landmarks')
            M, _ = cv2.estimateAffinePartial2D(src, TEMPLATE)
            if M is None or not np.isfinite(M).all():
                raise ValueError('Alignment failed')
            crop = cv2.warpAffine(img, M, (112, 112), borderValue=0)
            crops.append(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB))
            records.append({'source': str(path), 'face_index': i,
                'bbox': [int(v) for v in face['facial_area']],
                'detector_score': float(face['score'])})
        except (KeyError, ValueError, TypeError, cv2.error) as exc:
            failures.append({'face_index': i, 'error': str(exc)})
    if crops:
        x = np.asarray(crops, dtype=np.float32)
        vectors = encoder.predict(preprocess_input(x.copy()),
                                  batch_size=128, verbose=0)
        if not np.isfinite(vectors).all() or not np.allclose(
                np.linalg.norm(vectors, axis=1), 1, atol=1e-4):
            raise ValueError('Invalid model embeddings')
        for record, vector in zip(records, vectors):
            record['embedding'] = vector.astype(np.float32)
    return records, failures

def compare(a, b):
    a, b = np.asarray(a, dtype=np.float32), np.asarray(b, dtype=np.float32)
    if (a.shape != (128,) or b.shape != (128,) or
        not np.isfinite(a).all() or not np.isfinite(b).all() or
        not np.isclose(np.linalg.norm(a), 1, atol=1e-4) or
        not np.isclose(np.linalg.norm(b), 1, atol=1e-4)):
        raise ValueError('Expected two normalized 128-D embeddings')
    d2 = float(np.sum((a - b) ** 2))
    decision = ('candidate_match' if d2 <= LOW else
                'uncertain' if d2 <= HIGH else 'different')
    return {'squared_distance': d2, 'decision': decision}
```

Do not divide images by 255 before `preprocess_input`; the model was trained on RGB float32 pixel values in [0,255] passed to Keras ResNet-50 preprocessing. The preprocessing function internally handles channel order and ImageNet mean subtraction. Do not add a second normalization step. Flip test-time augmentation was disabled in the evaluated configuration. The model itself normalizes embeddings.

## 7. Implementation sequence and acceptance checks
1. Copy the two recognition files and reproduce the tested Python environment. Record library versions and SHA-256 hashes for model, threshold file and detector weights.
2. Load the models once at application startup. Verify encoder shapes (None,112,112,3) and (None,128), finite values and unit norms.
3. Scan an input folder, decode each original image and run the detector for all faces. Handle unreadable and no-face images explicitly.
4. Align, preprocess and embed all valid detections. Save a unique face ID, original photo ID/path, bounding box, detector score, embedding index, model version and status. Save embeddings as float32 arrays; keep metadata row order identical. Persist failures and no-face records. For large folders batch across photos rather than retaining all images in memory.
5. Test pair comparison with consented same-person and different-person images, threshold boundary tests, group photos, no-face images and failed reads. A self-comparison should give approximately zero distance. Check that repeated inference produces consistent results.
6. Validate on an independent labeled collection before claiming system-level accuracy; do not tune on the final test set. Record false accepts, false rejects and uncertain cases. Protect biometric data: local access controls, consent, minimal retention, deletion and no public sharing of embeddings.
7. Expose embeddings and comparison results to the later clustering module. Do not automatically group or move original photos at this stage. The eventual organizer can reference or copy a group photo into multiple identity folders.

## 8. Deliverable boundaries
The selected recognition baseline is ready for integration, not yet independently validated for deployment. Clustering V1 and V2 are retained as separate experiments and are deliberately outside this implementation. The saved model paths were confirmed by the user's directory listing, not by direct inspection of Drive. The reference implementation has not been run against the private model or detector weights. Exact package versions and the RetinaFace weight cache remain to be recorded.

## Evidence used
- Train_Siamese_ResNet50_Triplet_Kaggle.ipynb: training configuration.
- Test_LFW_Siamese_Updated.ipynb: detector, alignment, preprocessing and encoder loading implementation.
- User-provided LFW verification and threshold calibration results; Google Drive directory and threshold JSON output.
