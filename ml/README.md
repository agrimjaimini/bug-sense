# BugSense ML Pipeline

Machine learning pipeline combining PyTorch embeddings with LightGBM classification.



## Quick Start

```bash
# Install dependencies
make install

# Train models
make train

# Export to ONNX
make export
```

## Training

```bash
# With synthetic data
python src/train.py --samples 5000

# With custom data
python src/train.py --data data/bugs.csv
```

Expected CSV format:
```
id,title,description,component,severity,duplicate_count,reporter_bug_count,created_at
```

## Export to ONNX

```bash
python src/export_onnx.py --models-dir models
```

## Features

### Text Embeddings (128 dimensions)
- Generated using DistilBERT fine-tuned projection
- Captures semantic meaning of bug descriptions

### Structured Features
- Text statistics (length, word count)
- Urgency signals (keywords like "crash", "critical")
- Stack trace and code snippet detection
- Component historical severity rates
- Duplicate ticket signals
- Reporter history and reputation
- Temporal features (time of day, day of week)


