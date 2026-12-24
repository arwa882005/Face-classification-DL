# Model checkpoints
Use the paths below relative to the repository root.

| Component | Path |
|---|---|
| RetinaFace | models/.deepface/weights/retinaface.h5 |
| InsightFace Buffalo_L | models/arcface/w600k_r50.onnx |

prepare_models.py can obtain both research weights. Check the upstream usage terms. Clustering and merge algorithms live in src with thresholds in arcface.json.
