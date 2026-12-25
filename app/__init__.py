"""Settings for small laptops. They must be in place before numpy and TensorFlow are imported."""
import os

# TensorFlow's oneDNN kernels ran out of memory on an 8 GB laptop
os.environ.setdefault('TF_ENABLE_ONEDNN_OPTS', '0')
os.environ.setdefault('TF_CPP_MIN_LOG_LEVEL', '2')
# OpenBLAS reserves memory for every thread
os.environ.setdefault('OPENBLAS_NUM_THREADS', '2')
