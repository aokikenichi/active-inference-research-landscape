"""Verify generated routes, fragment targets, assets and the publication boundary."""
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path("dist").resolve()
SITE = json.loads(Path("design/sitemap.json").read_text())
FIGURES = json.loads(Path("figures/figure_catalog.json").read_text())

class Page(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.file = file
        self.ids = []
        self.links = []
        self.remote = set()
        self.tags = Counter()
        self.metadata = {}
        self.figures = []
        self.math = 0
        self.errors = 0
        self.feed(file.read_text())
        assert len(self.ids) == len(set(self.ids)), file

    def handle_starttag(self, tag, attrs):
        self.tags[tag] += 1
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "meta":
            self.metadata[attrs.get("name") or attrs.get("property")] = attrs.get("content")
        if tag in {"a", "link", "script", "img"}:
            url = attrs.get("href") or attrs.get("src")
            if url:
                parsed = urlsplit(url)
                if not parsed.scheme and not parsed.netloc:
                    self.links.append(parsed)
                if tag == "a" and parsed.scheme in {"http", "https"}:
                    self.remote.add(url)
        if tag in {"span", "code"} and "katex-error" in attrs.get("class", ""):
            self.errors += 1
        if tag == "math":
            self.math += 1
        if tag == "img" and "/figures/" in attrs.get("src", ""):
            assert attrs.get("alt"), self.file
            self.figures.append(Path(attrs["src"]).stem)

expected = {ROOT / route["path"] / "index.html" for route in SITE["routes"]}
redirects = {ROOT / SITE["alias_path_pattern"].format(old_id=old) / "index.html" for old in SITE["aliases"]}
assert set(ROOT.rglob("*.html")) == expected | redirects | {ROOT / "404.html"}
pages = {file: Page(file) for file in [*expected, *redirects, ROOT / "404.html"]}
counts = Counter()
external = set()
for file,page in pages.items():
    assert page.tags["h1"] == 1, file
    assert page.errors == 0, file
    if file in expected:
        assert all(page.metadata.get(key) for key in ("description","og:title","og:description","og:url","research-cutoff","application-version")), file
    for link in page.links:
        raw = unquote(link.path)
        if raw.startswith("/"):
            base = urlsplit(page.metadata["og:url"]).path
            assert file.name == "404.html" and raw.startswith(base), (file,raw)
            path = ROOT / raw.removeprefix(base)
        else:
            path = (file.parent / raw).resolve() if raw else file
        if path.is_dir():
            path /= "index.html"
        assert path.is_relative_to(ROOT) and path.is_file(), (file, raw)
        if link.fragment and path in pages:
            assert unquote(link.fragment) in pages[path].ids, (file, link)
        counts["internal_references"] += 1
    external |= page.remote
    counts["mathml_nodes"] += page.math

for route in SITE["routes"]:
    if route["template"] == "equation-detail":
        assert pages[ROOT / route["path"] / "index.html"].math > 0, route["id"]
for figure in FIGURES:
    for rid in figure["page_ids"]:
        route = next(row for row in SITE["routes"] if row["id"] == rid)
        assert figure["id"] in pages[ROOT / route["path"] / "index.html"].figures, (rid, figure["id"])
    tree = ET.parse(ROOT / "assets" / "figures" / (figure["id"] + ".svg"))
    assert all(not any("href" in key and value.startswith(("http:", "https:")) for key,value in elem.attrib.items())
        for elem in tree.iter())
for file in ROOT.rglob("*"):
    assert not file.is_symlink(), file
    if file.is_file():
        rel = file.relative_to(ROOT)
        assert rel.parts[0] not in {"reports","validation","handover","src","content","schemas",".git"}
        assert file.suffix not in {".md",".log",".env",".py",".map"}
assert not list((ROOT / "data").glob("*audit*"))
assert all(row["id"] not in {"AI-P046","AI-P102"} for row in json.loads((ROOT/"data/papers.json").read_text()))
assert all("source_level_step3" not in row for row in json.loads((ROOT/"data/evidence.json").read_text()))
assert len(json.loads((ROOT/"data/labs.json").read_text())) == 7
sitemap = ET.parse(ROOT/"sitemap.xml")
assert len(sitemap.getroot()) == len(expected)
counts.update(canonical=len(expected),redirects=len(redirects),html_files=len(pages),external_urls=len(external),
              figures=len(FIGURES),equation_pages=sum(row["template"]=="equation-detail" for row in SITE["routes"]))
Path("reports/step5/site-check.json").write_text(json.dumps(counts,indent=2)+"\n")
Path("reports/step5/external-urls.json").write_text(json.dumps(sorted(external),indent=2)+"\n")
print("Pass", dict(counts))
