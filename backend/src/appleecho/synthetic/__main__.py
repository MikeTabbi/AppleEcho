"""Command line: ``python -m appleecho.synthetic [--out PATH] [--seed N] [--years Y ...]``."""

import argparse
from pathlib import Path

from appleecho.config import DEFAULT_SYNTHETIC_DATASET
from appleecho.synthetic.generator import DEFAULT_SEED, DEFAULT_YEARS, GeneratorConfig, generate
from appleecho.synthetic.writer import write_dataset


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m appleecho.synthetic",
        description="Generate AppleEcho's deterministic synthetic dataset (fictional data only).",
    )
    parser.add_argument("--out", type=Path, default=DEFAULT_SYNTHETIC_DATASET)
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--years", type=int, nargs="+", default=list(DEFAULT_YEARS))
    parser.add_argument("--force", action="store_true", help="replace an existing file")
    args = parser.parse_args(argv)

    config = GeneratorConfig(seed=args.seed, years=tuple(sorted(set(args.years))))
    dataset = generate(config)
    path = write_dataset(dataset, args.out, overwrite=args.force)
    print(f"Synthetic dataset written to {path}")
    print(
        f"  seed {config.seed} · years {', '.join(map(str, config.years))} · "
        f"{len(dataset.contacts)} contacts · {len(dataset.messages):,} messages · "
        f"{len(dataset.calls):,} calls"
    )
    print(f"  fingerprint {dataset.fingerprint()[:16]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
