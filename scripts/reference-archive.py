"""Package only runnable educational reference material for the static site."""
from pathlib import Path
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED

root = Path("labs")
sources = [root / "README.md", *root.glob("expected_outputs/*.json"), *root.glob("specifications/*.md")]
reference = root / "reference_python"
sources.extend([reference / "build_fixtures.py", *reference.glob("tests/*.py")])
for path in (reference / "experiments").rglob("*"):
    if path.is_file() and "__pycache__" not in path.parts and path.name != "environment.json":
        if path.suffix in {".py", ".md", ".txt"} or path.name == "config.json":
            sources.append(path)
sources.extend((reference / "validation").glob("primary_source_checks.py"))
with ZipFile(argv[1], "w", ZIP_DEFLATED) as archive:
    archive.writestr("README.md", """# Python reference for the Interactive Labs

Use Python 3.12. The course models and fixture details are in labs/specifications/.

    cd labs/reference_python
    python -m venv .venv
    . .venv/bin/activate
    python -m pip install -r experiments/requirements.txt
    MPLBACKEND=Agg python experiments/run_all.py
    python -m unittest discover -s tests -v
    python validation/primary_source_checks.py

The original fixed fixtures are in labs/expected_outputs/. In a working copy,
python build_fixtures.py regenerates them. These educational models use their own
conditions and do not execute the original SPM/MATLAB study.
""")
    for path in sorted(set(sources)):
        archive.write(path, path.as_posix())
