# FaceOrganizer experiment walkthrough

Start with [the project index](../PROJECT_INDEX.md) for setup and [the artifact index](../ARTIFACT_INDEX.md) for local files.

| Stage | Implementation or notebook | Weights, inputs and results |
|---|---|---|
| RetinaFace detection and alignment | [WIDER FACE notebook](../Notebooks/RetinaFace_WIDERFACE_Evaluation.ipynb), [local adapter](../Experiment_11/src/vision.py) | [Detector weights](../models/retinaface/), [detector results](../results/retinaface/), [aligned LFW cache](../data/lfw_aligned/) |
| Siamese V1 | [Training](../Notebooks/Train_Siamese_ResNet50_Triplet_Kaggle.ipynb), [LFW test](../Notebooks/Test_LFW_Siamese_Updated.ipynb) | [Best and last checkpoints](../models/siamese/), [CASIA splits](../data/splits/), [training logs](../results/training/), [LFW outputs](../results/lfw/) |
| Siamese V2 | [Fine-tuning and LFW test](../Notebooks/FaceOrganizer_V2_Colab.ipynb) | [Best and last checkpoints](../models/siamese/), [paired V1/V2 embeddings and verification](../results/resnet50_triplet_v2/) |
| Early clustering experiments | [V2 LFW clustering](../Notebooks/Test_Clustering_V2_LFW.ipynb), [threshold and neighborhood analysis](../Notebooks/FaceOrganizer_Clustering_Analysis.ipynb), [graph clustering](../Notebooks/FaceOrganizer_Graph_Clustering.ipynb) | [LFW artifacts](../results/lfw/) and notebook outputs. Includes average linkage, DBSCAN, mutual KNN, Chinese Whispers and Leiden. Later Colab-only diagnostics are not reconstructed from aggregate scores. |
| Learned affinity, Experiments 07 and 08 | [Affinity notebook](../Notebooks/FaceOrganizer_Learned_Affinity_07.ipynb) | [MLP checkpoints and calibrators](../models/affinity/), [training, ablation and clustering runs](../results/learned_affinity/) |
| Automatic cleaning, Experiment 10 | [Cleaning notebook](../Notebooks/FaceOrganizer_Automatic_Cleaning_10.ipynb) | [V1 and V2 sweeps, diagnostics and review exports](../results/automatic_cleaning_10/) |
| Local end-to-end system, Experiment 11 | [Application notebook](../Experiment_11/Experiment_11.ipynb), [clustering source](../Experiment_11/src/clustering.py), [merge source](../Experiment_11/src/merge.py) | [Timestamped local runs](../Experiment_11/results/), with per-face assignments, previews and grouped photo copies. The default uses trained Siamese V2. |
| Pretrained ArcFace comparison, Experiment 12 | [Adapter](../Experiment_11/src/arcface.py), [comparison script](../Experiment_11/compare_arcface.py), [merge runner](../Experiment_11/post_merge.py) | [Local research weights](../Experiment_11/models/arcface/), [comparison runs](../Experiment_11/results/arcface_comparison/), and later dated local exports. This is a benchmark against a pretrained encoder. |
| Self-trained ArcFace | [CASIA 95/5 training and LFW testing](../Notebooks/Train_ArcFace_CASIA_95_5_Test_LFW.ipynb) | Training, encoder checkpoint and measured LFW results pending. [Local adapter config](../Experiment_11/trained_arcface.json) expects the trained export. |

## Data

The original CASIA-WebFace and LFW datasets are available in the parent Project directory under `datasets/WebFace-112x112` and `datasets/(LFW) Dataset`. The [dataset folder](../data/datasets/) contains any local archive copies. Verify a copy before relying on it. The [aligned LFW cache](../data/lfw_aligned/) and [CASIA identity split](../data/splits/) are already inside FaceOrganizer. The 6,000-pair manifest is under `results/lfw`.

## Reading the results

Training identity accuracy, LFW pair verification accuracy, and face clustering F1 measure different tasks. For the personal albums, coverage counts faces grouped into multi-face folders. Precision and recall require identity labels. Same-photo alerts identify possible conflicts for review.

Use the [clustering catalog](../models/clustering/README.md) to find the active algorithms and the experimental trainable MLPs. Keep datasets, personal photographs, raw embeddings and private runs in the local research workspace. The earlier source-only GitHub package is a separate snapshot.
