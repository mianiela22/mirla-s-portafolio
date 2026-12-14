"""Copy the generated site into an empty directory for preview or deployment."""
import argparse
from pathlib import Path
from shutil import copy2, copytree
from urllib.parse import urlsplit

from content import DATA, ROOT, RUNTIME_FILES, STAGE_FOLDERS, published_chapters, read

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path)
output = parser.parse_args().output.resolve()
output.mkdir(parents=True, exist_ok=True)
if any(output.iterdir()):
    parser.error("Use an empty output directory to avoid keeping old or hidden exhibits.")

def copy(relative):
    source = (ROOT / relative).resolve()
    if not source.is_relative_to(ROOT) or not source.is_file():
        raise ValueError(f"Invalid publication asset: {relative}")
    destination = output / source.relative_to(ROOT)
    destination.parent.mkdir(parents=True, exist_ok=True)
    copy2(source, destination)

for directory in ("css", "js", "images"):
    copytree(ROOT / directory, output / directory)
copy("index.html")
copy("projects.html")
for path in (
    *RUNTIME_FILES.values(), "projects.json", "courses.json", "evidence-sources.json", "model.json", "students.json",
    "verification.json", "word-counts.json", "ai/opening.json", "math/opening.json",
):
    copy(Path("data") / path)
for tab, chapters in published_chapters().items():
    for chapter in chapters:
        for step in range(len(chapter["steps"]) + 1):
            stage_path = Path("data") / STAGE_FOLDERS[tab] / f'ch{chapter["number"]}_s{step}.json'
            copy(stage_path)
            exhibit = read(ROOT / stage_path)
            if isinstance(exhibit["data"], dict) and exhibit["data"].get("extra"):
                copy(exhibit["data"]["extra"])
for build_script in ("build_stages.py", "build_ai_stages.py", "build_math_stages.py", "stage_writer.py"):
    copy(Path("tools") / build_script)
site = read(DATA / "site.json")
for asset in [site["contact"]["resume"], site["contact"].get("cv"), *(item.get("code") for item in site["best_work"])]:
    if asset and not urlsplit(asset).scheme:
        copy(asset)
print(f"Packaged the portfolio in {output}")
