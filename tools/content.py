"""Load the editable sources and preserve chapter IDs across ordering changes."""
import json
from stage_writer import ROOT

DATA = ROOT / "data"
STAGE_FOLDERS = {"data-science": "stages", "ai": "ai", "mathematics": "math"}
RUNTIME_FILES = {"data-science": "claims.json", "ai": "ai/claims.json", "mathematics": "math/claims.json"}

def asset_version():
    """Short hash of every stylesheet and script, appended to their URLs so browsers
    never pair a new page with a stale cached file."""
    from hashlib import sha256
    digest = sha256()
    for path in sorted([*ROOT.glob("css/*.css"), *ROOT.glob("js/*.js")]):
        digest.update(path.read_bytes())
    return digest.hexdigest()[:10]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def chapter_anchor(tab, number):
    return f"claim-{number}" if tab == "data-science" else f"{STAGE_FOLDERS[tab]}/ch{number}"

def step_anchor(tab, number, step):
    return f"{chapter_anchor(tab, number)}/{step}"

def chapters_for(tab):
    chapters = [read(path) for path in sorted((DATA / "chapters" / tab).glob("*.json"))]
    numbers = [entry["number"] for entry in chapters]
    if len(set(numbers)) != len(numbers):
        raise ValueError(f"{tab} repeats a chapter number")
    return sorted(chapters, key=lambda entry: (entry["order"], entry["number"]))

def is_published(tab, chapter):
    if not chapter["published"]:
        return False
    stage = DATA / STAGE_FOLDERS[tab] / f'ch{chapter["number"]}_s0.json'
    if not stage.is_file():
        raise ValueError(f"Published chapter needs its opening stage: {stage.relative_to(ROOT)}")
    return read(stage)["kind"] != "placeholder"

def published_chapters():
    return {tab: [chapter for chapter in chapters_for(tab) if is_published(tab, chapter)]
            for tab in STAGE_FOLDERS}

def write_indexes(chapters):
    for tab, entries in chapters.items():
        (DATA / RUNTIME_FILES[tab]).write_text(
            json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
