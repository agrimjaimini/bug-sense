"""
PyTorch model for generating text embeddings from bug descriptions.
Uses a lightweight transformer architecture for feature extraction.
"""

import torch
import torch.nn as nn
from transformers import AutoTokenizer, AutoModel
from typing import List, Optional
import numpy as np


class BugTextEncoder(nn.Module):
    """
    PyTorch model that generates embeddings from bug text.
    Uses a pre-trained transformer with a custom projection head.
    """

    def __init__(
        self,
        base_model: str = "distilbert-base-uncased",
        embedding_dim: int = 128,
        dropout: float = 0.1
    ):
        super().__init__()

        # Load pre-trained transformer
        self.transformer = AutoModel.from_pretrained(base_model)

        # Freeze early layers for efficiency
        for param in list(self.transformer.parameters())[:-2]:
            param.requires_grad = False

        # Get transformer output dimension
        transformer_dim = self.transformer.config.hidden_size

        # Projection head to reduce dimensionality
        self.projection = nn.Sequential(
            nn.Linear(transformer_dim, 256),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(256, embedding_dim),
            nn.Tanh()
        )

        self.embedding_dim = embedding_dim

    def forward(
        self,
        input_ids: torch.Tensor,
        attention_mask: torch.Tensor
    ) -> torch.Tensor:
        """
        Generate embeddings from tokenized text.

        Args:
            input_ids: Tokenized input (batch_size, seq_len)
            attention_mask: Attention mask (batch_size, seq_len)

        Returns:
            Embeddings of shape (batch_size, embedding_dim)
        """
        # Get transformer outputs
        outputs = self.transformer(
            input_ids=input_ids,
            attention_mask=attention_mask
        )

        # Use [CLS] token representation
        cls_embedding = outputs.last_hidden_state[:, 0, :]

        # Project to target dimension
        embeddings = self.projection(cls_embedding)

        return embeddings


class EmbeddingGenerator:
    """
    Wrapper class for generating embeddings from text strings.
    Handles tokenization and batch processing.
    """

    def __init__(
        self,
        model_path: Optional[str] = None,
        base_model: str = "distilbert-base-uncased",
        embedding_dim: int = 128,
        device: Optional[str] = None
    ):
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")

        # Initialize tokenizer
        self.tokenizer = AutoTokenizer.from_pretrained(base_model)

        # Initialize or load model
        self.model = BugTextEncoder(
            base_model=base_model,
            embedding_dim=embedding_dim
        ).to(self.device)

        if model_path:
            self.model.load_state_dict(torch.load(model_path, map_location=self.device))

        self.model.eval()

    def generate_embeddings(
        self,
        texts: List[str],
        batch_size: int = 32
    ) -> np.ndarray:
        """
        Generate embeddings for a list of texts.

        Args:
            texts: List of text strings
            batch_size: Batch size for processing

        Returns:
            Numpy array of embeddings (num_texts, embedding_dim)
        """
        all_embeddings = []

        with torch.no_grad():
            for i in range(0, len(texts), batch_size):
                batch_texts = texts[i:i + batch_size]

                # Tokenize
                encoded = self.tokenizer(
                    batch_texts,
                    padding=True,
                    truncation=True,
                    max_length=512,
                    return_tensors="pt"
                )

                # Move to device
                input_ids = encoded['input_ids'].to(self.device)
                attention_mask = encoded['attention_mask'].to(self.device)

                # Generate embeddings
                embeddings = self.model(input_ids, attention_mask)

                all_embeddings.append(embeddings.cpu().numpy())

        return np.vstack(all_embeddings)

    def save_model(self, path: str):
        """Save model weights."""
        torch.save(self.model.state_dict(), path)
