"""Shared exporter for the independently generated discipline exhibits."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def writer(tab):
    directory = ROOT / "data" / tab
    directory.mkdir(exist_ok=True)

    def stage(chapter, step, kind, title, data, note="", code=""):
        output = dict(kind=kind, title=title, data=data, note=note, snippet=code)
        (directory / f"ch{chapter}_s{step}.json").write_text(
            json.dumps(output, allow_nan=False, ensure_ascii=False, separators=(",", ":")) + "\n",
            encoding="utf-8",
        )
    return stage
