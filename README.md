# Mirla Irías Carbajal · Data Science Portfolio

**Live site: [mianiela22.github.io/mirla-s-portafolio](https://mianiela22.github.io/mirla-s-portafolio/)** · [Projects](https://mianiela22.github.io/mirla-s-portafolio/projects.html) · [Résumé (PDF)](https://mianiela22.github.io/mirla-s-portafolio/files/Mirla_Irias_Carbajal_Resume.pdf)

An interactive portfolio where each chapter is one claim about what I can do, proven on real project data. Readers fix the flaws in a chart to see the evidence, and can check the numbers themselves with SQL that runs in the browser. It covers Data Science, AI and Mathematics, plus a page for all 16 of my projects.

Built with Python (the build scripts), JavaScript, D3 and sql.js, and deployed with GitHub Actions to GitHub Pages.

The rest of this README explains how to edit and rebuild the site.

## Edit from GitHub

- Edit [data/site.json](data/site.json) for your bio, contact links, résumé, tab introductions, and `spotlight`: the project IDs shown in the **What I've built** panel at the top of the Data Science tab. For a résumé, upload the PDF to the repository and set `contact.resume` to its relative path or a public HTTPS URL.
- Each file in [data/chapters](data/chapters/) holds one chapter's opening, notes, evidence links, and steps. Smaller `order` numbers appear first. Set `published` to `false` to hide a chapter from the site, its evidence table, and its SQL indexes. Keep the `number` stable so links and data files still match. This repository is public, so store private drafts elsewhere.
- The **Projects** page (`projects.html`) is built from [data/projects.json](data/projects.json): add or edit a project there (title, summary, skills, `tools`, `category`, `github`, `writeup`, `featured`). Projects appear in the order they are listed, so keep the most relevant first. `tools` are the languages and tools shown as tags over the tile picture. `category` is one of `data-science`, `ml`, `client`, `teaching` or `app`. The homepage's **More projects** list is built from the same file. Tool lists come from `profile.skill_groups` in the same file. Only fields that are filled in are shown. To show screenshots, put WebP files in `images/projects/` and list them under the project's `images` as `src`, `alt`, `width` and `height`; blur other people's names and photos first.
- The generated `index.html`, `projects.html` and `claims.json` files are build outputs. Edit their sources above. A step's project evidence lists a key from `evidence_sources` in `site.json` and an optional repository path or HTTPS link. Keep the existing step sequence when editing copy. Changing which steps use which data requires updating the corresponding stage files.

### Review and publish

1. On GitHub, open an edit branch and create a pull request.
2. Under **Checks**, open **Portfolio**. Its run summary links to the downloadable `portfolio-preview` artifact. Extract it and open `index.html` for a static review. To check the live charts locally, serve the extracted folder with `python3 -m http.server 3000` and open `http://localhost:3000/`.
3. Merge the pull request after the checks pass. The workflow builds from the editable files and deploys the artifact from `main`.

For the first deployment with this workflow, set **Settings → Pages → Build and deployment → Source → GitHub Actions** after the workflow file is in `main`. Then open **Actions → Portfolio → Run workflow**. This is a one-time setup. The workflow checks generated links, stage files, and numerical consistency. Confirmed broken public evidence links fail the build; temporary external outages are listed in the check log.

## Résumé and CV

The downloadable PDFs in `files/` are rendered from `cv/resume.html` (one page) and `cv/cv.html` (full CV). Edit the HTML, then run `node tools/build_cv.cjs` (it needs Playwright with Chromium) and commit the new PDFs. `contact.resume` and `contact.cv` in `data/site.json` point to them.

## Work locally

Run these commands from the repository:

```sh
python -B tools/build_page.py
python -B tools/check_site.py
python3 -m http.server 3000
```

Open `http://localhost:3000/`. Routine content edits use Python 3.12 and the committed exhibit data. No scientific packages or sibling repositories are needed.

## Recompute model and exhibit data

The generators use three sibling repositories: `student-dropout-prediction`, `bible-nlp-analysis`, and `Data_Science_For_Everyone`. Install NumPy, pandas, SciPy, scikit-learn, statsmodels, NetworkX, and spaCy with its `en_core_web_sm` model. Then run:

```sh
python -B tools/build_stages.py
python -B tools/build_math_stages.py
python -B tools/build_ai_stages.py
python -B tools/build_page.py
python -B tools/check_site.py
```

The timing models reproduce the published AUCs and first-semester recall before exporting data. The student records come from the [UCI dataset](https://archive.ics.uci.edu/dataset/697/predict+students+dropout+and+academic+success), CC BY 4.0. The AI script accepts `--training PATH` for a real six-stage training lab export. The page hides the training chapter until that export is available. Course details live in `data/courses.json`, and the illustrative LLM walkthrough is in `data/llm_chapter.json`.
