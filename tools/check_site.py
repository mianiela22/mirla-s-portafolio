"""Check generated exhibits and proof metadata before serving the site."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from content import ROOT, STAGE_FOLDERS, RUNTIME_FILES, published_chapters, chapter_anchor, step_anchor

def read(path):
    return json.loads(path.read_text())

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.hashes = set()
        self.evidence = set()
        self.local = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            assert attrs["id"] not in self.ids, attrs["id"]
            self.ids.add(attrs["id"])
        href = attrs.get("href", "")
        if href.startswith("#"):
            self.hashes.add(unquote(href[1:]))
        elif href.startswith("https://") and (urlsplit(href).hostname == "github.com" or attrs.get("data-evidence-url") is not None):
            self.evidence.add(href.split("#", 1)[0])
        elif href and not urlsplit(href).scheme:
            self.local.add(href.split("#", 1)[0].split("?", 1)[0])
        elif href and urlsplit(href).scheme not in ("https", "mailto"):
            raise AssertionError(f"Unsupported link scheme: {href}")

data = ROOT / "data"
courses = read(data / "courses.json")
evidence_sources = read(data / "evidence-sources.json")
html = Links()
html.feed((ROOT / "index.html").read_text())
projects_page = Links()
projects_page.feed((ROOT / "projects.html").read_text())
assert projects_page.hashes <= projects_page.ids, projects_page.hashes - projects_page.ids
html.evidence |= projects_page.evidence
html.local |= projects_page.local
assert html.hashes <= html.ids | {"ai", "math", "verify"}, html.hashes - html.ids
for href in html.local:
    path = (ROOT / href).resolve()
    assert path.is_relative_to(ROOT) and path.is_file(), f"Missing local link: {href}"
for tab, chapters in published_chapters().items():
    assert chapters == read(data / RUNTIME_FILES[tab]), f"Rebuild the {tab} chapter index"
    for claim in chapters:
        n = claim["number"]
        assert chapter_anchor(tab, n) in html.ids
        assert len(claim["stage_labels"]) == len(claim["steps"])+1, claim["title"]
        for index in range(len(claim["steps"])+1):
            path = data / STAGE_FOLDERS[tab] / f"ch{n}_s{index}.json"
            stage = read(path)
            assert stage["kind"] and stage["title"], path
            if tab == "ai" and n == 1:
                assert path.stat().st_size < 20_000, path
            if index:
                assert step_anchor(tab, n, index) in html.ids
                evidence = claim["steps"][index-1]
                assert set(evidence["courses"]) <= courses.keys(), evidence
                if tab == "ai" and n == 4 and index > 1:
                    assert not evidence["project"], evidence
                if evidence["project"]:
                    assert evidence["project"][0] in evidence_sources, evidence
verification = read(data / "verification.json")
recall = next(metric for metric in verification["metrics"] if metric["label"] == "After semester 1 recall")
ai_opening = read(data / "ai/opening.json")
math_opening = read(data / "math/opening.json")
assert len(ai_opening["points"]) == len(math_opening["observations"]) == recall["denominator"]
assert ai_opening["grid"] and all(0 <= bin_id < math_opening["bins"] for bin_id in math_opening["observations"])
chart = read(data / "math/ch2_s3.json")
assert 90 <= chart["data"]["stats"]["Intervals containing the true mean"] <= 99
ucs, greedy, astar = (read(data / f"ai/ch3_s{step}.json")["data"] for step in (2,3,4))
assert ucs["cost"] == astar["cost"] < greedy["cost"]
for path in ROOT.rglob("*"):
    if path.suffix in {".json", ".html", ".js", ".md", ".py"} and not {".git", "dist", "node_modules", ".venv"}.intersection(path.parts):
        assert ("claude.ai/" + "chat") not in path.read_text(), path
print("Verified chapter structure, routes, proof metadata, coverage, route costs, and exhibit file sizes.")


def check_link(url):
    try:
        with urlopen(Request(url, headers={"User-Agent": "Portfolio-Evidence-Check"}), timeout=10):
            return None
    except HTTPError as error:
        return ("broken" if error.code in (404, 410) else "unavailable", error.code, url)
    except (URLError, TimeoutError) as error:
        return ("unavailable", str(error), url)

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--check-evidence", action="store_true", help="Check public evidence URLs")
if parser.parse_args().check_evidence:
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = [result for result in pool.map(check_link, sorted(html.evidence)) if result]
    for state, reason, url in results:
        print(f"{state}: {url} ({reason})")
    assert not any(state == "broken" for state, _, _ in results), "One or more evidence links are broken"
    print(f"Checked {len(html.evidence)} external evidence links")
