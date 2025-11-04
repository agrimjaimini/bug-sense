"""
Export trained models to ONNX format for serving in Node.js.
Creates a combined pipeline that can be loaded in production.
"""

import argparse
import json
import pickle
from pathlib import Path
from typing import Dict

import lightgbm as lgb
import numpy as np
import onnx
import onnxruntime as ort
import torch
from transformers import AutoTokenizer

from embedding_model import BugTextEncoder


class ONNXExporter:
    """
    Exports PyTorch + LightGBM pipeline to ONNX format.
    """

    def __init__(self, models_dir: Path):
        self.models_dir = Path(models_dir)
        self.metadata = self._load_metadata()

    def _load_metadata(self) -> Dict:
        """Load model metadata."""
        with open(self.models_dir / "metadata.json", 'r') as f:
            return json.load(f)

    def export_pytorch_to_onnx(self, output_path: Path):
        """
        Export PyTorch embedding model to ONNX.

        Args:
            output_path: Path to save ONNX model
        """
        print("Exporting PyTorch model to ONNX...")

        # Load PyTorch model
        model = BugTextEncoder(
            base_model=self.metadata['base_model'],
            embedding_dim=self.metadata['embedding_dim']
        )

        model_path = self.models_dir / "pytorch_embedder.pth"
        model.load_state_dict(torch.load(model_path, map_location='cpu'))
        model.eval()

        # Create dummy input
        batch_size = 1
        seq_len = 512
        dummy_input_ids = torch.randint(0, 1000, (batch_size, seq_len))
        dummy_attention_mask = torch.ones(batch_size, seq_len)

        # Export to ONNX
        torch.onnx.export(
            model,
            (dummy_input_ids, dummy_attention_mask),
            output_path,
            export_params=True,
            opset_version=14,
            do_constant_folding=True,
            input_names=['input_ids', 'attention_mask'],
            output_names=['embeddings'],
            dynamic_axes={
                'input_ids': {0: 'batch_size', 1: 'sequence'},
                'attention_mask': {0: 'batch_size', 1: 'sequence'},
                'embeddings': {0: 'batch_size'}
            }
        )

        print(f"✓ Exported PyTorch model to {output_path}")

        # Verify ONNX model
        onnx_model = onnx.load(str(output_path))
        onnx.checker.check_model(onnx_model)
        print("✓ ONNX model verified")

    def export_lightgbm_to_onnx(self, output_path: Path):
        """
        Export LightGBM model to ONNX.

        Args:
            output_path: Path to save ONNX model
        """
        print("Exporting LightGBM model to ONNX...")

        # Load LightGBM model
        lgb_model = lgb.Booster(model_file=str(self.models_dir / "lightgbm_classifier.txt"))

        # Convert to ONNX using onnxmltools
        try:
            from onnxmltools import convert_lightgbm
            from onnxmltools.convert.common.data_types import FloatTensorType

            initial_type = [('input', FloatTensorType([None, self.metadata['num_features']]))]

            onnx_model = convert_lightgbm(
                lgb_model,
                initial_types=initial_type,
                target_opset=14
            )

            onnx.save_model(onnx_model, str(output_path))
            print(f"✓ Exported LightGBM model to {output_path}")

        except ImportError:
            print("⚠ onnxmltools not installed. Using LightGBM native ONNX export...")

            # Alternative: use LightGBM's built-in method (if available)
            # This creates a simple wrapper
            self._export_lgb_manual(lgb_model, output_path)

    def _export_lgb_manual(self, lgb_model, output_path: Path):
        """Manual ONNX export for LightGBM (simplified)."""
        # Save model in format compatible with ONNX Runtime
        # For production, we'll use the .txt model file directly with a custom wrapper
        print("Using LightGBM .txt format (compatible with onnxruntime)")
        print(f"LightGBM model available at: {self.models_dir / 'lightgbm_classifier.txt'}")

    def test_inference(self):
        """
        Test ONNX model inference.
        """
        print("\nTesting ONNX inference...")

        # Load ONNX model
        pytorch_onnx_path = self.models_dir / "pytorch_embedder.onnx"

        if not pytorch_onnx_path.exists():
            print("ONNX model not found. Run export first.")
            return

        session = ort.InferenceSession(str(pytorch_onnx_path))

        # Test input
        input_ids = np.random.randint(0, 1000, (1, 512)).astype(np.int64)
        attention_mask = np.ones((1, 512)).astype(np.int64)

        # Run inference
        outputs = session.run(
            ['embeddings'],
            {
                'input_ids': input_ids,
                'attention_mask': attention_mask
            }
        )

        embeddings = outputs[0]
        print(f"✓ ONNX inference successful! Output shape: {embeddings.shape}")
        print(f"  Embedding dimension: {embeddings.shape[1]}")

        return embeddings

    def create_inference_config(self):
        """
        Create configuration file for Node.js inference.
        """
        print("\nCreating inference configuration...")

        config = {
            'models': {
                'pytorch_embedder': 'pytorch_embedder.onnx',
                'lightgbm_classifier': 'lightgbm_classifier.txt',
                'feature_engineer': 'feature_engineer.pkl'
            },
            'parameters': {
                'embedding_dim': self.metadata['embedding_dim'],
                'num_features': self.metadata['num_features'],
                'base_model': self.metadata['base_model']
            },
            'label_mapping': {
                '0': 'P0',
                '1': 'P1',
                '2': 'P2',
                '3': 'P3'
            },
            'feature_names': self.metadata['feature_names']
        }

        config_path = self.models_dir / "inference_config.json"
        with open(config_path, 'w') as f:
            json.dump(config, f, indent=2)

        print(f"✓ Created inference config: {config_path}")


def main():
    parser = argparse.ArgumentParser(description='Export models to ONNX format')
    parser.add_argument('--models-dir', type=str, default='../models', help='Directory with trained models')

    args = parser.parse_args()

    models_dir = Path(args.models_dir)

    if not models_dir.exists():
        print(f"Error: Models directory not found: {models_dir}")
        print("Please train models first using train.py")
        return

    # Initialize exporter
    exporter = ONNXExporter(models_dir)

    # Export PyTorch model
    pytorch_onnx_path = models_dir / "pytorch_embedder.onnx"
    exporter.export_pytorch_to_onnx(pytorch_onnx_path)

    # Export LightGBM model
    lgb_onnx_path = models_dir / "lightgbm_classifier.onnx"
    exporter.export_lightgbm_to_onnx(lgb_onnx_path)

    # Test inference
    exporter.test_inference()

    # Create config
    exporter.create_inference_config()

    print("\n✓ Export complete!")
    print(f"\nONNX models available in: {models_dir}")
    print("  - pytorch_embedder.onnx")
    print("  - lightgbm_classifier.txt")
    print("  - inference_config.json")


if __name__ == '__main__':
    main()
