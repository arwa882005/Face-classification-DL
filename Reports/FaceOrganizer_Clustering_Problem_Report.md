# FaceOrganizer — Clustering Problem and Experiment Report

**Date:** 19 December 2026  
**Status:** Research and development deferred; recognition subsystem remains selected.  
**Companion document:** `FaceOrganizer_Recognition_System_Report.md`

## 1. Executive summary

The project aims to organize photographs into anonymous identity groups. RetinaFace and the trained Siamese ResNet-50 recognition model are selected for main-system integration. Clustering is a separate downstream problem and is not finalized.

The recognition pipeline achieved 93.58% mean verification accuracy and 98.40% ROC-AUC on LFW. However, grouping 5,985 face embeddings belonging to 423 identities produced substantial contamination and fragmentation. The best simple clustering baseline (V1) reached 82.41% Pairwise F1 and 69.01% BCubed F1. A three-stage alternative (V2) achieved 69.73% BCubed F1, but reduced Pairwise F1 to 81.34% and did not satisfy the proposed 90% purity and precision requirements.

**Decision:** Preserve both experiments, freeze the current detection and recognition configuration for integration, and defer clustering optimization. Do not present V2 as a validated final clustering solution.

## 2. Upstream models and data

| Component | Configuration |
|---|---|
| Face detection | Pretrained RetinaFace; detection confidence 0.50 |
| Alignment | Five-point alignment, 112 × 112 RGB |
| Recognition model | Siamese ResNet-50, ImageNet initialization |
| Training | CASIA-WebFace, Triplet Loss, margin 0.20, 12 epochs |
| Embedding | 128-dimensional L2-normalized vector |
| Recognition distance | Squared Euclidean |
| General verification threshold | 0.970 |
| Conservative recognition threshold | 0.760 |
| Clustering development data | LFW identities with at least five images |
| Development subset | 5,985 embeddings, 423 identities |

Selected model: `models/siamese/resnet50_triplet_best.keras`. Recognition configuration: `models/siamese/threshold_config.json`. These paths are relative to the FaceOrganizer root. Do not overwrite these files with clustering parameters. V2 reuses existing embeddings and does not train or change model weights.

Recognition is a pairwise decision. Clustering groups many faces simultaneously; a pairwise threshold cannot automatically serve as a clustering cutoff. For normalized embeddings, squared Euclidean distance is in [0,4]. The hierarchical algorithms used ordinary Euclidean distance; a squared-cutoff parameter of 0.600 corresponds to an ordinary Euclidean linkage cutoff of sqrt(0.600) = 0.774597. Average linkage averages ordinary Euclidean distances, not squared distances.

## 3. Why clustering is difficult

- **Contamination:** a predicted group contains multiple real identities.
- **Fragmentation:** photographs of one identity appear in multiple predicted groups.
- **Singleton isolation:** one face remains alone. This is not always an error in deployment; in the LFW subset every identity has at least five photos.
- **Error accumulation:** many potential cross-identity connections exist in a large photo collection. A low pairwise false-acceptance rate does not guarantee clean groups.
- **Unequal identity sizes:** pairwise metrics give greater weight to identities with many photos; BCubed metrics average per-face precision and recall and provide a complementary view.

Verification results do not directly measure clustering accuracy. The model's LFW TAR at FAR 1% was 75.50%; this indicates a tradeoff between recovering matches and avoiding false matches. It does not establish the exact cause of clustering errors.

## 4. Initial clustering experiments

All following scores are percentages unless otherwise stated. Results are from the reported LFW development subset.

### Average linkage initial sweep

| Squared cutoff | Clusters | Singletons | Pairwise P | Pairwise R | Pairwise F1 | BCubed F1 |
|---:|---:|---:|---:|---:|---:|---:|
| 1.3407 | 31 | 1 | 3.14 | 97.32 | 6.09 | 13.96 |
| 0.970 | 166 | 5 | 18.21 | 92.67 | 30.44 | 43.24 |
| 0.935 | 194 | 8 | 23.02 | 91.23 | 36.76 | 47.33 |
| 0.760 | 407 | 45 | 38.38 | 88.49 | 53.54 | 59.91 |
| 0.655 | 630 | 128 | 66.81 | 84.47 | 74.61 | 67.22 |
| 0.590 | 843 | 226 | 82.75 | 81.58 | 82.16 | 68.72 |

### DBSCAN (min_samples=2)

| Squared cutoff | Clusters | Largest cluster | Pairwise F1 | BCubed F1 |
|---:|---:|---:|---:|---:|
| 1.3407 | 1 | 5985 | 2.64 | 2.67 |
| 0.970 | 1 | 5985 | 2.64 | 2.67 |
| 0.935 | 1 | 5985 | 2.64 | 2.67 |
| 0.760 | 1 | 5985 | 2.64 | 2.67 |
| 0.655 | 15 | 5971 | 2.65 | 3.13 |
| 0.590 | 49 | 5936 | 2.68 | 4.27 |

Density connectivity created near-global groups at the tested settings. This does not rule out other DBSCAN configurations. Noise points were treated as separate singleton clusters for evaluation.

### Best reported configurations by method

| Method | Ordinary linkage/epsilon cutoff | Clusters | Pairwise P | Pairwise R | Pairwise F1 | BCubed F1 |
|---|---:|---:|---:|---:|---:|---:|
| Average | 0.7746 | 803 | 82.61 | 82.20 | 82.41 | 69.01 |
| Ward | 1.8023 | 289 | 73.02 | 31.76 | 44.27 | 60.83 |
| Complete | 0.8062 | 1236 | 87.35 | 12.86 | 22.41 | 46.49 |
| DBSCAN | 0.7681 | 49 | 1.36 | 99.79 | 2.68 | 4.27 |

Ward cutoff is not directly comparable to pairwise Euclidean distance. Complete linkage's best reported BCubed F1 lies at the upper edge of its tested range; no universal ranking is established.

## 5. Clustering V1 and error analysis

V1 uses SciPy hierarchical average linkage, Euclidean distance, and cutoff sqrt(0.600). It is the simple reference baseline, not a production choice.

| Metric | V1 |
|---|---:|
| Total clusters | 803 |
| Pure clusters (including singletons) | 450 |
| Pure non-singleton clusters | 250 |
| Mixed clusters | 353 (43.96%) |
| Singletons | 200 (3.34% of faces) |
| Weighted purity | 79.85% |
| Faces in mixed clusters | 4441 (74.20%) |
| Non-dominant faces | 1206 (20.15%) |
| Fragmented identities | 348 of 423 (82.27%) |
| Unfragmented identities | 75 |
| Mean clusters per identity | 3.54 |
| Mean identity completeness | 69.05% |
| Pairwise F1 | 82.41% |
| BCubed F1 | 69.01% |

Weighted purity is the sum of each cluster's largest ground-truth identity count divided by all faces. It is not an end-to-end classification accuracy. Singletons are automatically pure. A mixed cluster can contain many correct dominant-identity faces, so the mixed-cluster face count is not the error count.

Examples of contamination:

| Cluster | Faces | Identities | Non-dominant faces | Purity |
|---:|---:|---:|---:|---:|
| 420 | 146 | 17 | 73 | 50.00% |
| 374 | 72 | 11 | 40 | 44.44% |
| 421 | 55 | 17 | 38 | 30.91% |
| 414 | 36 | 14 | 27 | 25.00% |
| 465 | 34 | 10 | 26 | 23.53% |
| 526 | 520 | 8 | 24 | 95.38% |

Cluster 526 contains 496 faces of its dominant ground-truth identity (530 total in the subset), plus 24 other faces. The remaining 34 faces of that identity occur across 19 other clusters. This illustrates contamination and fragmentation at the same time. Some other identities have completeness below 30%.

## 6. Clustering V2 — Experimental design

V2 was intended to create cleaner initial groups and recover fragments selectively:

1. Strict average linkage with squared-cutoff parameter 0.475 (ordinary cutoff 0.6892).
2. Merge only multi-face groups when normalized centroid squared distance, median cross-face squared distance, and 90th percentile cross-face squared distance pass thresholds. Recompute candidates after accepted merges.
3. Compare isolated faces to frozen multi-face groups. Require centroid, median and 90th percentile distance checks plus a margin to the second-nearest centroid. Keep uncertain faces isolated.

Ground-truth labels are used to evaluate and select configurations, not to decide individual merges. V2 cannot undo contamination already present in strict seeds. The 90th percentile check permits some incompatible cross-pairs. Frozen recovery references limit propagation through newly assigned singletons, but do not guarantee consistency among all recovered faces.

### Tested parameter grid (squared Euclidean)

| Merge setting | Centroid max | Median max | Q90 max | Accepted merges |
|---|---:|---:|---:|---:|
| M0 | 0.35 | 0.50 | 0.70 | 54 |
| M1 | 0.45 | 0.60 | 0.80 | 297 |
| M2 | 0.55 | 0.70 | 0.95 | 477 |
| M3 | 0.65 | 0.80 | 1.05 | 569 |

| Recovery setting | Centroid max | Median max | Q90 max | Minimum margin |
|---|---:|---:|---:|---:|
| S0 | 0.35 | 0.50 | 0.70 | 0.10 |
| S1 | 0.45 | 0.60 | 0.80 | 0.08 |
| S2 | 0.55 | 0.70 | 0.95 | 0.05 |

There are 16 V2 configurations (four merge-only and twelve merge-plus-recovery), plus two baselines.

### Full reported V2 sweep

| Run | Clusters | Singletons | Purity % | Completeness % | Pairwise P % | Pairwise R % | Pairwise F1 % | BCubed F1 % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| M0 | 1368 | 615 | 88.32 | 60.48 | 92.50 | 62.97 | 74.93 | 66.03 |
| M0_S0 | 1364 | 611 | 88.32 | 60.50 | 92.50 | 63.01 | 74.96 | 66.09 |
| M0_S1 | 1277 | 524 | 87.90 | 61.99 | 92.46 | 63.35 | 75.19 | 66.70 |
| M0_S2 | 1127 | 374 | 86.92 | 63.45 | 92.27 | 63.56 | 75.27 | 67.04 |
| M1 | 1125 | 615 | 82.42 | 66.32 | 81.47 | 80.51 | 80.99 | 68.89 |
| M1_S0 | 1123 | 613 | 82.42 | 66.34 | 81.48 | 80.52 | 81.00 | 68.92 |
| M1_S1 | 1033 | 523 | 82.02 | 67.80 | 81.50 | 81.00 | 81.25 | 69.47 |
| M1_S2 | 885 | 375 | 81.02 | 69.58 | 81.37 | 81.30 | 81.34 | 69.73 |
| M2 | 945 | 615 | 72.53 | 70.29 | 57.86 | 84.58 | 68.71 | 65.77 |
| M2_S0 | 945 | 615 | 72.53 | 70.29 | 57.86 | 84.58 | 68.71 | 65.77 |
| M2_S1 | 864 | 534 | 72.21 | 71.83 | 57.96 | 85.06 | 68.95 | 66.13 |
| M2_S2 | 732 | 402 | 71.33 | 73.71 | 57.92 | 85.45 | 69.04 | 66.20 |
| M3 | 853 | 615 | 64.06 | 71.80 | 40.48 | 86.80 | 55.21 | 60.12 |
| M3_S0 | 853 | 615 | 64.06 | 71.80 | 40.48 | 86.80 | 55.21 | 60.12 |
| M3_S1 | 800 | 562 | 63.88 | 72.94 | 40.54 | 87.06 | 55.32 | 60.29 |
| M3_S2 | 691 | 453 | 63.16 | 74.43 | 40.55 | 87.42 | 55.40 | 60.11 |

## 7. V1 versus selected V2

| Metric | V1 | Strict seeds | V2 M1_S2 |
|---|---:|---:|---:|
| Clusters | 803 | 1422 | 885 |
| Singletons | 200 | 615 | 375 |
| Mixed cluster rate | 43.96% | 21.66% | 30.28% |
| Purity | 79.85% | 88.97% | 81.02% |
| Completeness | 69.05% | 58.99% | 69.58% |
| Pairwise precision | 82.61% | 93.23% | 81.37% |
| Pairwise recall | 82.20% | 62.18% | 81.30% |
| Pairwise F1 | 82.41% | 74.60% | 81.34% |
| BCubed precision | 72.70% | 84.98% | 74.05% |
| BCubed F1 | 69.01% | 65.05% | 69.73% |

V2 improves BCubed F1 by 0.72 percentage points, purity by 1.17 points and mean completeness by 0.53 points, but decreases Pairwise F1 by 1.07 points. Its mixed-cluster rate decreases by 13.68 points, but that metric is affected by the number and sizes of clusters, including singletons. It is not sufficient alone to establish improved folder quality.

The M1 merging stage reduced seed precision from 93.23% to 81.47% while increasing recall from 62.18% to 80.51%. S2 recovered 240 singletons, yielding 81.37% precision and 81.30% recall. Thus the principal precision loss occurred during merging. Permissive M2 and M3 settings made contamination substantially worse.

### Targets and outcome

| Proposed target | Achieved by selected V2 |
|---|---:|
| Purity >= 90% | 81.02% |
| Pairwise precision >= 90% | 81.37% |
| Pairwise F1 >= 85% | 81.34% |
| BCubed F1 >= 75% | 69.73% |
| Mean completeness >= 80% | 69.58% |

None were achieved. No V2 candidate met both the purity and precision gates. The notebook therefore selected M1_S2 by maximum BCubed F1 among V2 candidates as a fallback, not as an approved production model.

## 8. Root cause assessment and limitations

**Established:** contamination, fragmentation, precision loss during relaxed merging, and limited benefit from the tested V2 design.

**Hypotheses, not established causes:** insufficient embedding separation, pose or lighting variation, low image quality, alignment errors, or insufficient training. More epochs, a different loss, or another clustering algorithm might help but are not proven solutions.

LFW was reused for recognition threshold calibration and clustering development. Results are not independent deployment estimates. Potential CASIA/LFW identity overlap remains unverified. LFW's target-face selection also differs from processing all faces in group photographs. No visual error review establishing specific alignment failures was provided. Full linkage sweep tables beyond the reported rows should be consulted in saved CSV files if required.

## 9. Files and reproducibility

Relative to `FaceOrganizer/`:

- `models/siamese/resnet50_triplet_best.keras` and `threshold_config.json`: preserve unchanged.
- `results/lfw/emb_resnet50_triplet.npy` and `emb_resnet50_triplet.csv`: V1/V2 inputs; preserve row correspondence.
- `results/lfw/cluster_threshold_sweep_resnet50_triplet.csv`, `optimized_clustering.csv`, `best_clustering_methods.csv`: V1 experiments.
- `results/lfw/cluster_error_analysis/`: V1 diagnostics and face assignments.
- `results/lfw/clustering_v2/`: V2 output destination configured in `Test_Clustering_V2_LFW.ipynb`.

Expected V2 outputs: `sweep.csv`, `comparison.csv`, `comparison.png`, `assignments.csv`, `candidate_config.json`. The notebook's final code cell was inspected; it writes these files and prints `Saved to` with the output directory. Reported tables and chart establish that the experiment ran, but the final save message and actual Google Drive contents have not been independently verified.

Run the following in Colab after mounting Drive at `/content/gdrive`:

```python
from pathlib import Path
import json
p = Path('/content/gdrive/MyDrive/FaceOrganizer/results/lfw/clustering_v2')
for name in ['sweep.csv', 'comparison.csv', 'comparison.png',
             'assignments.csv', 'candidate_config.json']:
    f = p / name
    print(name, f.stat().st_size if f.is_file() else 'MISSING')
if (p / 'candidate_config.json').is_file():
    print(json.loads((p / 'candidate_config.json').read_text()))
```

Expected candidate: M1_S2, seed squared threshold 0.475, `status=development_only`, `meets_precision_purity_targets=false`. If files are missing and original runtime variables are available, rerun only the final save cell. Otherwise rerun the V2 notebook using saved embeddings; no GPU, training or RetinaFace extraction is necessary.

## 10. Current implementation decision and future work

Build the main detection, alignment, embedding and pairwise verification pipeline now. Preserve recognition thresholds 0.760 and 0.970 and do not substitute clustering thresholds for them. Store face-level embeddings and source-photo references so clustering can be plugged in later. Avoid automatically claiming identity folders are correct or treating uncertain faces as confirmed matches. Use consenting photo subjects and protect embeddings as biometric data.

When clustering research resumes, consider inspecting false merges/splits and alignment, measuring neighborhood purity, comparing embedding variants, and testing graph or density-based alternatives under matched conditions. Freeze any candidate before evaluating an independent labeled, consent-based photo collection. These are future experiments, not requirements to implement now.

**Instructor discussion:** Should the project prioritize higher-purity clusters with human review, further embedding training, or an alternative clustering method? Which metrics and independent test protocol should determine success?

## Evidence basis

This report uses the training and evaluation outputs shared during the project discussion, the supplied V1 error-analysis tables, the V2 pasted results (18 rows), and the inspected V2 notebook source. It does not claim independent execution or verification of private Google Drive files.
