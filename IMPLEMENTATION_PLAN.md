# Implementation plan

A polished local interface for the existing FaceOrganizer pipeline. No database and no job system. The code in `src/`,
the notebooks, evaluation scripts, `arcface.json` and all thresholds stay unchanged.

## How it fits together

```
React + TypeScript UI  ->  small local FastAPI app  ->  existing organize() in src/organizer.py
                                 |
                  library/  (git-ignored): photos, thumbnails, latest run, library.json
```

| File | Role |
|---|---|
| `app/pipeline.py` | Calls the unchanged `organize()`. Wraps the detector and embedder to count progress and remember results per picture |
| `app/library.py` | People, names, corrections, review questions, undo. Saved in `library/library.json` |
| `app/server.py` | Local API and the built interface, on `127.0.0.1` only |
| `frontend/` | The interface. `frontend/dist` is committed, so Node.js is needed only to change it |

## Grouping and corrections

- Grouping is the existing `expanded` mode (mutual top-20 neighbours, squared distance up to 1.15, Chinese Whispers, seed 42).
  It runs again over all faces after every import, as it always did.
- Faces already in a person stay there. A new face joins the person who has most of its cluster, or becomes a new person.
- Manual changes always win over later clustering. Rejected matches are remembered.
- The last action can be undone.

## "Is this the same person?"

Three values that already exist in the project decide which faces are asked about. They never change the clustering.

| Value (squared distance) | Source | Use |
|---|---|---|
| 0.95 | `strict` mode in `arcface.json` | A grouped face whose nearest face in its group is farther than this is asked about |
| 1.15 | `expanded` mode in `arcface.json` | The grouping cutoff itself |
| 1.48 | LFW 10-fold threshold in the main notebook | An ungrouped face within this distance of a person, or two groups whose closest faces are within it, are asked about |

A person who already appears in the same photo is not suggested. The interface shows distances, never a probability,
because no calibration has been done.

## What was found in the original project

- The pipeline is a one-shot batch script. It numbers photos and people by position, so both can change when photos are added.
- Uncertain faces and people who appear once are both reported as `Unassigned`.
- **No clustering score exists for Buffalo_L.** Saved clustering metrics (best pairwise F1 82.4%) belong to an older
  128-value Siamese model. The README statement that `expanded` performed best has no result file behind it.
- Buffalo_L's recorded LFW accuracy is 99.82%. This is pair verification, not grouping quality.
- `results/README.md` cites 88.15% for a self-trained model, but no file or notebook here supports it.
- `Experiment_11.ipynb` needs a `config.json` that is not in the repository. The main notebook needs `torch`,
  `facenet-pytorch` and `scikit-learn`, which are not in `requirements.lock`.
- `setup.ps1` needs `uv` and does not download the model weights. `setup_app.ps1` is separate and does.
- Clustering builds full distance matrices. Estimated peak memory: 1.2 GB for 10,000 faces, 4.8 GB for 20,000 (not measured).
- The committed main notebook contains visible photos and names of people.
- Buffalo_L weights are for non-commercial research use only.

## Steps

1. Run the existing pipeline locally and check it.
2. Local API and grouping logic, with tests.
3. Design preview of People and the photo viewer, for approval.
4. Remaining screens: All Photos, person gallery, import, review, group management.
5. Setup and start scripts, README section, demo guide.
6. Check the complete demonstration workflow and every screen in four themes and two languages.
