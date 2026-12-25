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

## Photo library app

A local interface for the same pipeline: import photos, browse people, correct groups and review uncertain matches. It uses the Expanded mode. Everything stays on this computer.

```powershell
powershell -ExecutionPolicy Bypass -File setup_app.ps1   # once: Python packages and model weights
.\start.bat                                              # or double-click it
```

The app opens at http://127.0.0.1:8765. Photos, names and corrections are kept in library/, which Git ignores. Use `start.bat --library some-folder` for a separate library. The code is in [app](app) (Python) and [frontend](frontend) (React). Node is needed only to change the interface: `cd frontend; npm install; npm run build`.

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
