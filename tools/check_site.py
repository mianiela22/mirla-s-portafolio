"""Check generated exhibits and proof metadata before serving the site."""
import json
from html.parser import HTMLParser
from urllib.parse import unquote

from stage_writer import ROOT

def read(path):
    return json.loads(path.read_text())

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.hashes = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            assert attrs["id"] not in self.ids, attrs["id"]
            self.ids.add(attrs["id"])
        href = attrs.get("href", "")
        if href.startswith("#"):
            self.hashes.add(unquote(href[1:]))

data = ROOT / "data"
courses = read(data / "courses.json")
html = Links()
html.feed((ROOT / "index.html").read_text())
assert html.hashes <= html.ids | {"ai", "math", "verify"}, html.hashes - html.ids
for tab, total in (("ai", 5), ("math", 6)):
    claims = read(data / tab / "claims.json")
    assert len(claims) == total
    for n, claim in enumerate(claims, 1):
        assert len(claim["stage_labels"]) == len(claim["steps"])+1
        for index in range(len(claim["steps"])+1):
            path = data / tab / f"ch{n}_s{index}.json"
            stage = read(path)
            assert stage["kind"] and stage["title"], path
            if tab == "ai" and n == 1:
                assert path.stat().st_size < 20_000, path
            if index:
                proof = claim["steps"][index-1]
                assert set(proof["courses"]) <= courses.keys(), proof
                if tab == "ai" and n == 4 and index > 1:
                    assert not proof["project"], proof
                if proof["project"]:
                    assert proof["project"][0] in {"dropout","bible","course"}, proof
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
    if path.suffix in {".json", ".html", ".js", ".md", ".py"} and ".git" not in path.parts:
        assert ("claude.ai/" + "chat") not in path.read_text(), path
print("Verified chapter structure, routes, proof metadata, coverage, route costs, and exhibit file sizes.")
