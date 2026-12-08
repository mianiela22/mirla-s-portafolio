# Mirla Irias · Why should you hire me?

A scroll-through portfolio with seven claims demonstrated on real data. The public site is hosted on GitHub Pages with plain HTML, CSS and JavaScript.

## Preview

Run `python3 -m http.server 3000` and open `http://localhost:3000/`. No build step is required to serve the committed files.

## Update the evidence

The site uses three sibling repositories: `student-dropout-prediction`, `bible-nlp-analysis`, and `Data_Science_For_Everyone`. With pandas, NumPy, scikit-learn and Pillow installed, run `python tools/build_stages.py` to regenerate the exhibits. Its timing models must reproduce the published AUCs and first-semester recall before the script exports model data. The student dataset is from [UCI](https://archive.ics.uci.edu/dataset/697/predict+students+dropout+and+academic+success), CC BY 4.0. The Bible and Survivor exhibits use the source projects' published data and analysis.

Edit `data/claims.json` for claim and step copy. Edit `data/profile.json` to add public contact information. Run `python tools/build_page.py` after either change to regenerate the accessible static HTML. Regenerate both when editing the stage sequence.

## Build the AI and Mathematics exhibits

The two tabs work at `#ai` and `#math`. Individual steps can be linked as `#ai/ch3_s4` or `#math/ch2_s3`.

Install SciPy, statsmodels, scikit-learn, pandas, NumPy, NetworkX, and spaCy with its `en_core_web_sm` model, then run:

```sh
python tools/build_math_stages.py
python tools/build_ai_stages.py
python tools/build_page.py
python -B tools/check_site.py
```

The AI script accepts `--training PATH` for an actual neural-network lab export. An export contains six chart stages, each with a `series` array and optional `images` records with `src`, `label`, and `prediction`. The page generator omits the training chapter until a lab export is available. Course metadata lives in `data/courses.json`. The responsible-LLM walkthrough uses illustrative copy from `data/llm_chapter.json`.
