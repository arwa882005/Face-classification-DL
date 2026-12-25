# FaceOrganizer

A local photo organizer that detects and aligns faces with RetinaFace, embeds each face with InsightFace Buffalo_L (ArcFace), clusters similar faces and exports proposed person folders. Group photos can appear in multiple folders. Every proposed person folder includes an Identity.jpg contact sheet.

## Local setup

Use Python 3.11 on Windows. From Experiment_11 run:

```powershell
.\setup.ps1
```

or manually:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
.\.venv\Scripts\python.exe prepare_models.py
```

See [models](models/README.md) for checkpoint locations. Place your photos under input_photos, then run:

```powershell
.\.venv\Scripts\python.exe run.py
```

For optional post-clustering merging, pass a saved run folder to post_merge.py. Use only trusted configurations because the adapter factory imports local Python code.

## Which file does what

| Step | File |
|---|---|
| Entry point | [run.py](run.py) |
| Pipeline (scan, detect, align, embed, cluster, export) | [src/organizer.py](src/organizer.py) |
| RetinaFace detection (`Retina`) and five-point alignment (`FivePoint`) | [src/vision.py](src/vision.py) |
| Buffalo_L embedder (`ArcFace`) | [src/arcface.py](src/arcface.py) |
| Clustering (`Strict`, `Balanced`) | [src/clustering.py](src/clustering.py) |
| Component loader and shared paths | [src/components.py](src/components.py) |
| Configuration (classes, cutoffs) | [arcface.json](arcface.json) |
| Optional merge | [src/merge.py](src/merge.py), [post_merge.py](post_merge.py), [merge.json](merge.json) |

## How a photograph becomes a person folder

1. **Read the album.** The runner scans input_photos recursively. The original files stay in place.
2. **Detect faces.** RetinaFace finds face boxes and five landmarks per face. Check the annotated images in detected for misses.
3. **Align each face.** The landmarks guide a geometric transform into a standard 112 x 112 RGB crop.
4. **Embed.** Buffalo_L turns each aligned crop into a normalized 512-dimensional vector.
5. **Cluster by similarity.** Faces are compared using squared Euclidean distance. No predefined number of people is required.
6. **Review and organize.** Each original is copied once per proposed person folder. Unassigned holds unresolved faces, and no_faces holds photos without detections.

### Modes (arcface.json)

- **Strict** keeps nearby faces that appear in each other's top 20 neighbors and pass a tight cutoff, then groups them with Chinese Whispers.
- **Expanded** uses the same algorithm with a looser cutoff (the best-performing mode in our tests).
- **Balanced** uses average linkage with guarded cleaning.

### Inspect a run

Open the timestamped directory under results. Start with summary.json for counts, timing and coverage. Use photos.csv for input errors and faces.csv to trace an assignment to a photo. Keep embeddings.npy, crops, contact sheets and all album outputs private.

InsightFace pretrained weights follow the upstream non-commercial research terms. Review proposed folders before relying on identity assignments.

## ArcFace test results on LFW

10-fold evaluation on the official LFW pairs. ArcFace is the pretrained InsightFace Buffalo_L model (not trained by us), compared with a pretrained Inception-ResNet V1 (VGGFace2) on the same pairs and folds.

| Metric (mean ± std) | ArcFace (Buffalo_L) | Inception-ResNet V1 |
|---|---|---|
| Accuracy | 99.82 ± 0.27% | 99.22 ± 0.50% |
| Precision | 100.00 ± 0.00% | 99.63 ± 0.40% |
| Recall | 99.63 ± 0.53% | 98.80 ± 0.92% |
| F1 | 99.82 ± 0.27% | 99.21 ± 0.51% |
| ROC-AUC | 0.9993 ± 0.0018 | 0.9992 ± 0.0008 |
| TAR at FAR=1% | 99.83 ± 0.32% | 99.23 ± 0.70% |

![ROC curves on LFW](results/lfw/arcface_roc.png)

![Distances of same and different pairs](results/lfw/arcface_distances.png)

Source: the saved outputs of [the complete pipeline notebook](Notebooks/FaceOrganizer_Complete_Pipeline.ipynb).
