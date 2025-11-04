"""
Training script for BugSense severity classification.
Combines PyTorch embeddings with LightGBM classifier.
"""

import argparse
import json
import pickle
from pathlib import Path
from typing import Tuple

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix
import torch

from embedding_model import BugTextEncoder, EmbeddingGenerator
from feature_engineering import FeatureEngineer, create_sample_dataset


class BugSenseTrainer:
    """
    Trains the hybrid PyTorch + LightGBM model for bug severity classification.
    """

    def __init__(
        self,
        embedding_dim: int = 128,
        base_model: str = "distilbert-base-uncased"
    ):
        self.embedding_dim = embedding_dim
        self.base_model = base_model

        # Initialize components
        self.embedding_generator = None
        self.feature_engineer = FeatureEngineer()
        self.lgb_model = None

        self.feature_names = []
        self.label_encoder = {'P0': 0, 'P1': 1, 'P2': 2, 'P3': 3}
        self.inverse_label_encoder = {v: k for k, v in self.label_encoder.items()}

    def prepare_data(
        self,
        df: pd.DataFrame,
        test_size: float = 0.2
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """
        Prepare training and test data.

        Args:
            df: DataFrame with bug tickets
            test_size: Proportion of data for testing

        Returns:
            X_train, X_test, y_train, y_test
        """
        print(f"Preparing data from {len(df)} samples...")

        # Split data
        train_df, test_df = train_test_split(df, test_size=test_size, random_state=42, stratify=df['severity'])

        print(f"Train: {len(train_df)}, Test: {len(test_df)}")

        # Initialize embedding generator
        print("Initializing PyTorch embedding model...")
        self.embedding_generator = EmbeddingGenerator(
            base_model=self.base_model,
            embedding_dim=self.embedding_dim
        )

        # Generate text embeddings
        print("Generating text embeddings with PyTorch...")
        train_texts = (train_df['title'] + ' ' + train_df['description']).tolist()
        test_texts = (test_df['title'] + ' ' + test_df['description']).tolist()

        train_embeddings = self.embedding_generator.generate_embeddings(train_texts)
        test_embeddings = self.embedding_generator.generate_embeddings(test_texts)

        print(f"Embeddings shape: {train_embeddings.shape}")

        # Extract structured features
        print("Engineering structured features...")
        self.feature_engineer.fit(train_df)

        train_structured = self.feature_engineer.extract_structured_features(train_df)
        test_structured = self.feature_engineer.extract_structured_features(test_df)

        print(f"Structured features: {train_structured.shape[1]}")

        # Combine features
        X_train = self.feature_engineer.combine_features(train_embeddings, train_structured)
        X_test = self.feature_engineer.combine_features(test_embeddings, test_structured)

        # Store feature names
        self.feature_names = (
            [f'emb_{i}' for i in range(self.embedding_dim)] +
            train_structured.columns.tolist()
        )

        print(f"Total features: {X_train.shape[1]}")

        # Encode labels
        y_train = train_df['severity'].map(self.label_encoder).values
        y_test = test_df['severity'].map(self.label_encoder).values

        return X_train, X_test, y_train, y_test

    def train(
        self,
        X_train: np.ndarray,
        y_train: np.ndarray,
        X_test: np.ndarray,
        y_test: np.ndarray
    ):
        """
        Train LightGBM model on combined features.

        Args:
            X_train: Training features
            y_train: Training labels
            X_test: Test features
            y_test: Test labels
        """
        print("\nTraining LightGBM classifier...")

        # Create datasets
        train_data = lgb.Dataset(
            X_train,
            label=y_train,
            feature_name=self.feature_names
        )
        test_data = lgb.Dataset(
            X_test,
            label=y_test,
            reference=train_data,
            feature_name=self.feature_names
        )

        # LightGBM parameters
        params = {
            'objective': 'multiclass',
            'num_class': 4,
            'metric': 'multi_logloss',
            'boosting_type': 'gbdt',
            'num_leaves': 31,
            'learning_rate': 0.05,
            'feature_fraction': 0.9,
            'bagging_fraction': 0.8,
            'bagging_freq': 5,
            'verbose': 0
        }

        # Train model
        self.lgb_model = lgb.train(
            params,
            train_data,
            num_boost_round=200,
            valid_sets=[train_data, test_data],
            valid_names=['train', 'test'],
            callbacks=[
                lgb.early_stopping(stopping_rounds=20),
                lgb.log_evaluation(period=10)
            ]
        )

        print("\nTraining complete!")

    def evaluate(
        self,
        X_test: np.ndarray,
        y_test: np.ndarray
    ):
        """
        Evaluate model performance.

        Args:
            X_test: Test features
            y_test: Test labels
        """
        print("\nEvaluating model...")

        # Predictions
        y_pred_proba = self.lgb_model.predict(X_test)
        y_pred = np.argmax(y_pred_proba, axis=1)

        # Classification report
        print("\nClassification Report:")
        print(classification_report(
            y_test,
            y_pred,
            target_names=['P0', 'P1', 'P2', 'P3']
        ))

        # Confusion matrix
        print("\nConfusion Matrix:")
        print(confusion_matrix(y_test, y_pred))

        # Feature importance
        importance = self.lgb_model.feature_importance(importance_type='gain')
        feature_importance = pd.DataFrame({
            'feature': self.feature_names,
            'importance': importance
        }).sort_values('importance', ascending=False)

        print("\nTop 15 Most Important Features:")
        print(feature_importance.head(15))

        return {
            'classification_report': classification_report(
                y_test, y_pred, target_names=['P0', 'P1', 'P2', 'P3'], output_dict=True
            ),
            'feature_importance': feature_importance.to_dict('records')
        }

    def save_models(self, output_dir: Path):
        """
        Save all trained models and artifacts.

        Args:
            output_dir: Directory to save models
        """
        output_dir.mkdir(parents=True, exist_ok=True)

        print(f"\nSaving models to {output_dir}...")

        # Save PyTorch embedding model
        pytorch_path = output_dir / "pytorch_embedder.pth"
        self.embedding_generator.save_model(str(pytorch_path))
        print(f"Saved PyTorch model: {pytorch_path}")

        # Save LightGBM model
        lgb_path = output_dir / "lightgbm_classifier.txt"
        self.lgb_model.save_model(str(lgb_path))
        print(f"Saved LightGBM model: {lgb_path}")

        # Save feature engineer
        feature_eng_path = output_dir / "feature_engineer.pkl"
        with open(feature_eng_path, 'wb') as f:
            pickle.dump(self.feature_engineer, f)
        print(f"Saved feature engineer: {feature_eng_path}")

        # Save metadata
        metadata = {
            'embedding_dim': self.embedding_dim,
            'base_model': self.base_model,
            'feature_names': self.feature_names,
            'label_encoder': self.label_encoder,
            'num_features': len(self.feature_names)
        }
        metadata_path = output_dir / "metadata.json"
        with open(metadata_path, 'w') as f:
            json.dump(metadata, f, indent=2)
        print(f"Saved metadata: {metadata_path}")


def main():
    parser = argparse.ArgumentParser(description='Train BugSense severity classifier')
    parser.add_argument('--data', type=str, help='Path to training data CSV')
    parser.add_argument('--output', type=str, default='../models', help='Output directory for models')
    parser.add_argument('--embedding-dim', type=int, default=128, help='Embedding dimension')
    parser.add_argument('--samples', type=int, default=5000, help='Number of synthetic samples if no data provided')

    args = parser.parse_args()

    # Load or generate data
    if args.data:
        print(f"Loading data from {args.data}...")
        df = pd.read_csv(args.data)
    else:
        print(f"Generating {args.samples} synthetic samples...")
        df = create_sample_dataset(n_samples=args.samples)

    print(f"\nDataset summary:")
    print(df['severity'].value_counts().sort_index())

    # Initialize trainer
    trainer = BugSenseTrainer(embedding_dim=args.embedding_dim)

    # Prepare data
    X_train, X_test, y_train, y_test = trainer.prepare_data(df)

    # Train model
    trainer.train(X_train, y_train, X_test, y_test)

    # Evaluate
    metrics = trainer.evaluate(X_test, y_test)

    # Save models
    output_dir = Path(args.output)
    trainer.save_models(output_dir)

    # Save metrics
    metrics_path = output_dir / "metrics.json"
    with open(metrics_path, 'w') as f:
        json.dump(metrics, f, indent=2)

    print("\n✓ Training complete!")


if __name__ == '__main__':
    main()
