"""Build and independently extract the v1 distribution with a payload manifest."""
from hashlib import sha256
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path.cwd()
NAME = "active-inference-research-landscape"
VERSION = json.loads(Path("site-config.json").read_text())["version"]
OUTPUT = ROOT / f"Active_Inference_Research_Landscape_{VERSION}.zip"
PARTS = (
    ".github", ".gitignore", "README.md", "CHANGELOG.md", "LICENSE.md", "DEPENDENCIES.md", "SOURCES.md", "RELEASE.md",
    "package.json", "package-lock.json", "site-config.json", "content", "data", "design", "figures",
    "handover", "labs", "reports", "schemas", "scripts", "src", "tests", "validation", "dist",
)
REQUIRED = {
    "README.md", "LICENSE.md", "RELEASE.md", "package-lock.json", "site-config.json",
    "dist/index.html", "dist/404.html", "dist/sitemap.xml", "dist/.nojekyll",
    "dist/lab-reference/reference-python.zip", "data/papers.json", "content/home.md",
    "src/scripts/labs/worker.mjs", "labs/reference_python/build_fixtures.py",
    "tests/numerics.mjs", "tests/browser.mjs", "tests/site.py", "reports/step5/validation-report.md",
    "reports/step5/browser.json", "reports/step5/external-http.json", ".github/workflows/pages.yml",
}
EXCLUDED = {"__pycache__", "node_modules", ".venv", ".DS_Store", ".git", "last-failure.png"}

def content_hash(path):
    return sha256(path.read_bytes()).hexdigest()

def payload():
    for part in PARTS:
        entry = Path(part)
        for file in sorted(entry.rglob("*")) if entry.is_dir() else [entry]:
            if file.is_file() and not any(piece in EXCLUDED for piece in file.parts) and file.suffix != ".pyc":
                assert not file.is_symlink(), file
                yield file

def verify(archive_path, entries):
    with ZipFile(archive_path) as archive, TemporaryDirectory(prefix="active-inference-release-") as temporary:
        assert archive.testzip() is None
        manifest_file = f"{NAME}/manifest.json"
        expected = {f"{NAME}/{file}" for file in entries} | {manifest_file}
        assert len(archive.namelist()) == len(expected) and set(archive.namelist()) == expected
        archive.extractall(temporary)
        unpacked = Path(temporary) / NAME
        metadata = json.loads((unpacked / "manifest.json").read_text())
        assert metadata["version"] == VERSION and metadata["files"] == entries
        for file, entry in entries.items():
            target = unpacked / file
            assert target.stat().st_size == entry["size"], file
            assert content_hash(target) == entry["sha256"], file
        assert REQUIRED.issubset(entries)
        run(["node","tests/numerics.mjs"],cwd=unpacked,check=True,capture_output=True,text=True)
        run(["python3","tests/site.py"],cwd=unpacked,check=True,capture_output=True,text=True)
        run(["node","scripts/build.mjs"],cwd=unpacked,check=True,capture_output=True,text=True)
        run(["python3","tests/site.py"],cwd=unpacked,check=True,capture_output=True,text=True)
        assert len(list((unpacked/"labs/expected_outputs").glob("LAB-*.json"))) == 7

files = list(payload())
entries = {file.as_posix(): {"size":file.stat().st_size,"sha256":content_hash(file)} for file in files}
assert REQUIRED.issubset(entries), sorted(REQUIRED.difference(entries))
with TemporaryDirectory(prefix="active-inference-archive-",dir=ROOT) as stage:
    candidate = Path(stage) / OUTPUT.name
    with ZipFile(candidate,"w",ZIP_DEFLATED,compresslevel=7) as archive:
        for file in files:
            archive.write(file,f"{NAME}/{file.as_posix()}")
        archive.writestr(f"{NAME}/manifest.json",
                         json.dumps({"version":VERSION,"files":entries},ensure_ascii=False,indent=2)+"\n")
    verify(candidate,entries)
    candidate.replace(OUTPUT)
sha = content_hash(OUTPUT)
OUTPUT.with_suffix(".zip.sha256").write_text(f"{sha}  {OUTPUT.name}\n")
print(f"Pass CRC, extraction, {len(files)} payload SHA-256 values, extracted numeric and website checks, and a clean rebuild")
print(f"{OUTPUT} ({OUTPUT.stat().st_size} bytes, SHA-256 {sha})")
