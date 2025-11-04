.PHONY: install train export test clean

install:
	pip install -r requirements.txt
	pip install onnxmltools skl2onnx

train:
	cd src && python train.py --samples 5000 --embedding-dim 128

export:
	cd src && python export_onnx.py --models-dir ../models

test:
	cd src && python -m pytest tests/ -v

clean:
	rm -rf models/*
	find . -type d -name __pycache__ -exec rm -rf {} +
	find . -type f -name "*.pyc" -delete

all: install train export
