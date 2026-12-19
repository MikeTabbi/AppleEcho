"""Deterministic, fictional communication data for development and tests."""

from appleecho.synthetic.generator import GeneratorConfig, SyntheticDataset, generate
from appleecho.synthetic.writer import write_dataset

__all__ = ["GeneratorConfig", "SyntheticDataset", "generate", "write_dataset"]
