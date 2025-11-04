"""
Feature engineering for bug ticket classification.
Combines text embeddings with structured features.
"""

import pandas as pd
import numpy as np
from typing import Dict, List, Tuple
from datetime import datetime
import re


class FeatureEngineer:
    """
    Extracts and engineers features from bug tickets.
    Combines text embeddings with structured signals.
    """

    def __init__(self):
        self.component_severity_map = {}
        self.component_frequency_map = {}
        self.owner_history_map = {}

    def fit(self, df: pd.DataFrame):
        """
        Learn feature statistics from training data.

        Args:
            df: DataFrame with columns [component, severity, owner, etc.]
        """
        # Component severity distribution
        self.component_severity_map = (
            df.groupby('component')['severity']
            .apply(lambda x: x.value_counts(normalize=True).to_dict())
            .to_dict()
        )

        # Component frequency
        self.component_frequency_map = (
            df['component'].value_counts(normalize=True).to_dict()
        )

        # Owner history (average severity)
        if 'owner' in df.columns:
            severity_map = {'P0': 0, 'P1': 1, 'P2': 2, 'P3': 3}
            df['severity_numeric'] = df['severity'].map(severity_map)
            self.owner_history_map = (
                df.groupby('owner')['severity_numeric'].mean().to_dict()
            )

        return self

    def extract_structured_features(
        self,
        df: pd.DataFrame
    ) -> pd.DataFrame:
        """
        Extract structured features from ticket metadata.

        Args:
            df: DataFrame with ticket information

        Returns:
            DataFrame with engineered features
        """
        features = pd.DataFrame()

        # Text statistics
        features['title_length'] = df['title'].str.len()
        features['description_length'] = df['description'].str.len()
        features['title_word_count'] = df['title'].str.split().str.len()
        features['description_word_count'] = df['description'].str.split().str.len()

        # Urgency signals in text
        urgency_keywords = ['crash', 'critical', 'urgent', 'blocking', 'broken', 'failure']
        features['urgency_keyword_count'] = df.apply(
            lambda row: sum(
                1 for kw in urgency_keywords
                if kw in row['title'].lower() or kw in row['description'].lower()
            ),
            axis=1
        )

        # Stack trace presence
        features['has_stack_trace'] = df['description'].str.contains(
            r'at\s+\w+\.\w+\(|Traceback|Exception|Error:',
            regex=True,
            case=False
        ).astype(int)

        # Code snippet presence
        features['has_code_snippet'] = df['description'].str.contains(
            r'```|`\w+`|\{\{|\}\}',
            regex=True
        ).astype(int)

        # Component features
        features['component_p0_rate'] = df['component'].map(
            lambda c: self.component_severity_map.get(c, {}).get('P0', 0.0)
        )
        features['component_p1_rate'] = df['component'].map(
            lambda c: self.component_severity_map.get(c, {}).get('P1', 0.0)
        )
        features['component_frequency'] = df['component'].map(
            lambda c: self.component_frequency_map.get(c, 0.0)
        )

        # Duplicate signals
        if 'duplicate_count' in df.columns:
            features['duplicate_count'] = df['duplicate_count']
            features['has_duplicates'] = (df['duplicate_count'] > 0).astype(int)
        else:
            features['duplicate_count'] = 0
            features['has_duplicates'] = 0

        # Owner history
        if 'owner' in df.columns:
            features['owner_avg_severity'] = df['owner'].map(
                lambda o: self.owner_history_map.get(o, 1.5)
            )
        else:
            features['owner_avg_severity'] = 1.5

        # Reporter reputation (if available)
        if 'reporter_bug_count' in df.columns:
            features['reporter_bug_count'] = df['reporter_bug_count']
            features['reporter_is_active'] = (df['reporter_bug_count'] > 10).astype(int)
        else:
            features['reporter_bug_count'] = 1
            features['reporter_is_active'] = 0

        # Time features
        if 'created_at' in df.columns:
            created = pd.to_datetime(df['created_at'])
            features['hour_of_day'] = created.dt.hour
            features['day_of_week'] = created.dt.dayofweek
            features['is_weekend'] = (created.dt.dayofweek >= 5).astype(int)

        return features

    def combine_features(
        self,
        embeddings: np.ndarray,
        structured_features: pd.DataFrame
    ) -> np.ndarray:
        """
        Combine text embeddings with structured features.

        Args:
            embeddings: Text embeddings array (n_samples, embedding_dim)
            structured_features: Structured features DataFrame

        Returns:
            Combined feature matrix
        """
        # Normalize structured features
        structured_array = structured_features.values

        # Simple standardization
        means = structured_array.mean(axis=0)
        stds = structured_array.std(axis=0) + 1e-8
        structured_normalized = (structured_array - means) / stds

        # Concatenate
        combined = np.hstack([embeddings, structured_normalized])

        return combined


def create_sample_dataset(n_samples: int = 1000) -> pd.DataFrame:
    """
    Create a synthetic bug ticket dataset for training.

    Args:
        n_samples: Number of samples to generate

    Returns:
        DataFrame with bug tickets
    """
    np.random.seed(42)

    components = ['Auth', 'API', 'Frontend', 'Database', 'Notifications', 'Search', 'Analytics']
    severities = ['P0', 'P1', 'P2', 'P3']
    severity_probs = [0.05, 0.15, 0.40, 0.40]  # P0 is rarest

    # Templates for different severity levels
    p0_templates = [
        "CRITICAL: System crash when {}",
        "Production outage: {} completely broken",
        "Data loss in {} - URGENT",
        "Security breach in {}",
        "Complete service failure in {}"
    ]

    p1_templates = [
        "Major bug: {} not working for all users",
        "Blocking issue: Cannot {} in production",
        "High priority: {} causing significant errors",
        "Critical path broken: {}",
        "Major regression in {}"
    ]

    p2_templates = [
        "Bug in {}: incorrect behavior",
        "Issue with {}: needs investigation",
        "{} not working as expected",
        "Problem in {}: affects some users",
        "Moderate bug in {}"
    ]

    p3_templates = [
        "Minor issue in {}: cosmetic problem",
        "Enhancement: improve {} functionality",
        "Low priority: {} could be better",
        "Minor bug: {} has small glitch",
        "Nice to have: optimize {}"
    ]

    template_map = {
        'P0': p0_templates,
        'P1': p1_templates,
        'P2': p2_templates,
        'P3': p3_templates
    }

    data = []

    for i in range(n_samples):
        severity = np.random.choice(severities, p=severity_probs)
        component = np.random.choice(components)

        # Generate title
        templates = template_map[severity]
        template = np.random.choice(templates)
        feature = np.random.choice(['login', 'search', 'upload', 'payment', 'export', 'sync'])
        title = template.format(feature)

        # Generate description
        if severity in ['P0', 'P1']:
            description = f"Detailed description of {feature} issue. "
            description += "Steps to reproduce:\n1. Open application\n2. Navigate to {} page\n3. Error occurs\n\n".format(component.lower())
            if np.random.random() > 0.5:
                description += "Stack trace:\nat com.example.{}.process()\nat com.example.main.execute()".format(component.lower())
        else:
            description = f"The {feature} feature in {component} has an issue. Please investigate."

        # Metadata
        duplicate_count = np.random.poisson(0.5) if severity in ['P0', 'P1'] else 0
        reporter_bug_count = np.random.randint(1, 50)

        data.append({
            'id': f'BUG-{i:05d}',
            'title': title,
            'description': description,
            'component': component,
            'severity': severity,
            'duplicate_count': duplicate_count,
            'reporter_bug_count': reporter_bug_count,
            'created_at': pd.Timestamp.now() - pd.Timedelta(days=np.random.randint(0, 365))
        })

    return pd.DataFrame(data)
