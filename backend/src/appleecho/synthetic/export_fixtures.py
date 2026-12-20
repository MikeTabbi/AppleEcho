"""Write the frontend's saved API fixtures from the real metric pipeline.

``python -m appleecho.synthetic.export_fixtures`` regenerates:

* ``frontend/src/wrapped/test/wrapped-{2025,2026}.synthetic.json``: the default synthetic dataset;
* ``frontend/src/features/design-lab/personalities/personas.synthetic.json``: one per personality.

Backend tests fail if these files differ from what the code computes now, so frontend tests and
the Design Lab always show real computed values. Everything in them is fictional.
"""

import json
import tempfile
from pathlib import Path

from appleecho.config import REPO_ROOT
from appleecho.metrics.wrapped import AnalysisScope, compute_wrapped
from appleecho.store import open_store
from appleecho.synthetic import GeneratorConfig, generate, write_dataset
from appleecho.synthetic.personas import FIXTURE_AS_OF, persona_fixtures

WRAPPED_DIR = REPO_ROOT / "frontend" / "src" / "wrapped" / "test"
PERSONA_FILE = (
    REPO_ROOT
    / "frontend"
    / "src"
    / "features"
    / "design-lab"
    / "personalities"
    / "personas.synthetic.json"
)
FIXTURE_SCOPE = AnalysisScope(today=FIXTURE_AS_OF)


def dumps(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="appleecho-fixtures-") as tmp:
        folder = Path(tmp)
        path = write_dataset(generate(GeneratorConfig()), folder / "synthetic.db")
        with open_store(path) as conn:
            for year in (2025, 2026):
                result = compute_wrapped(conn, year, FIXTURE_SCOPE)
                (WRAPPED_DIR / f"wrapped-{year}.synthetic.json").write_text(
                    dumps(result.model_dump(mode="json")), encoding="utf-8"
                )
        PERSONA_FILE.parent.mkdir(parents=True, exist_ok=True)
        PERSONA_FILE.write_text(dumps(persona_fixtures(folder)), encoding="utf-8")
    print("Fixtures written (synthetic data only).")


if __name__ == "__main__":
    main()
