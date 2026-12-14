"""Build the complete, readable no-JavaScript HTML from claim and profile data."""
from html import escape
import json
from content import DATA as data, ROOT as root, asset_version, chapter_anchor, published_chapters, read, step_anchor, write_indexes

site = read(data / "site.json")
version = asset_version()
profile = site["contact"]
featured = site["featured"]
published = published_chapters()
write_indexes(published)
claims = published["data-science"]
verification = read(data / "verification.json")
recall = next((metric for metric in verification["metrics"] if metric["label"] == featured["metric"]), None)
if recall is None or not isinstance(recall["numerator"], int) or not isinstance(recall["denominator"], int):
    raise ValueError('featured.metric in data/site.json must match a verified metric with a numerator and denominator')
if not 0 <= recall["numerator"] <= recall["denominator"] or not recall["denominator"]:
    raise ValueError("The featured result has invalid counts")
if abs(recall["value"] - recall["numerator"] / recall["denominator"]) > 1e-6:
    raise ValueError("The featured metric value does not match its verified counts")
recall_percent = f'{recall["value"]:.0%}'
recall_count = f'{recall["numerator"]:,} of {recall["denominator"]:,}'
missed = recall["denominator"] - recall["numerator"]
recall_squares = '<i></i>' * recall["numerator"] + '<i class="missed"></i>' * missed
visible_steps = {}
for tab, entries in published.items():
    for index, chapter in enumerate(entries):
        n = chapter["number"]
        for step in range(1, len(chapter["steps"]) + 1):
            canonical = step_anchor(tab, n, step)
            legacy = f"step-{n}-{step}" if tab == "data-science" else f"{chapter_anchor(tab, n)}_s{step}"
            visible_steps[legacy] = canonical
            visible_steps[canonical] = canonical

def first_chapter(tab):
    entries = published[tab]
    return "#" + chapter_anchor(tab, entries[0]["number"]) if entries else "#contact"

def step_link(step, label, attrs=""):
    if step not in visible_steps:
        return ""
    return f'<a href="#{escape(visible_steps[step], quote=True)}"{attrs}>{escape(label)} <span aria-hidden="true">↗</span></a>'

links = site["evidence_sources"]
(data / "evidence-sources.json").write_text(
    json.dumps({key: {"label": ref["label"], "public": bool(ref.get("url"))}
                for key, ref in links.items()}, ensure_ascii=False, indent=2) + "\n",
    encoding="utf-8",
)

def proof(key, path=""):
    reference = links[key]
    title = escape(reference["label"])
    url = reference.get("url")
    if path.startswith("https://"):
        url = path
    elif path and url:
        url = f'{url.rstrip("/")}/blob/{reference["branch"]}/{path}'
    if not url:
        return title
    return f'<a href="{escape(url, quote=True)}" target="_blank" rel="noopener noreferrer" data-evidence-url>{title} <span aria-hidden="true">↗</span></a>'

def contacts(primary=True):
    buttons = [("Email", f'mailto:{profile["email"]}' if profile["email"] else None),
               ("LinkedIn", profile["linkedin"]), ("Résumé", profile["resume"]), ("GitHub", profile["github"])]
    return '<div class="actions">' + ''.join(
        f'<a class="button{(' button-primary' if primary and title == 'Email' else '')}" href="{escape(url, quote=True)}">{title} <span aria-hidden="true">↗</span></a>'
        for title, url in buttons if url) + '</div>'

disciplines = {key: escape(site["tabs"][key]["label"]) for key in published}
tab_sources = {"ai": "ai", "mathematics": "math"}
tab_claims = {key: published[key] for key in tab_sources}
courses = read(data / "courses.json")
promises = {key: entry["intro"] for key, entry in site["tabs"].items()}
series = []
chapters = {discipline: [] for discipline in disciplines}
tab_buttons = "".join(
    f'<button type="button" id="tab-{key}" data-discipline-tab="{key}" aria-controls="panel-{key}">{label}</button>'
    for key, label in disciplines.items()
)
def chapter_footer(tab, index):
    entries = published[tab]
    if index + 1 < len(entries):
        following = entries[index + 1]
        href = "#" + chapter_anchor(tab, following["number"])
        label = f"Chapter {index + 2:02d}"
        title = escape(following["title"])
    else:
        href = f"#{tab_sources[tab]}-evidence" if tab in tab_sources else "#evidence"
        label = "Up next"
        title = "Where I did the work"
    return f'''<nav class="chapter-next" aria-label="Next chapter">
<a href="{href}"><span class="chapter-next-label">{label}</span><span class="chapter-next-title">{title}</span><span class="chapter-next-arrow" aria-hidden="true">→</span></a>
</nav>'''

def further_evidence(tab, chapter):
    anchors = {step_anchor(tab, chapter["number"], step)
               for step in range(1, len(chapter["steps"]) + 1)}
    items = []
    for work in site["best_work"]:
        if visible_steps.get(work["step"]) not in anchors:
            continue
        if work.get("data"):
            label, url = work["data"]
            items.append(f'<a href="{escape(url, quote=True)}" data-evidence-url>{escape(label)}</a>')
        if work.get("code"):
            items.append(f'<a href="{escape(work["code"], quote=True)}">Reproduction code</a>')
        if work.get("result") == "metric":
            items.append(f'<a href="#verify" data-metric="{escape(featured["metric"], quote=True)}">Verify in SQL</a>')
    return f'<p class="chapter-references">{"".join(items)}</p>' if items else ""

def book_spread(tab, index, chapter, title_id, cards, notes=""):
    title = escape(chapter["title"])
    intro = escape(chapter["intro"])
    references = notes + further_evidence(tab, chapter)
    steps = "".join(
        f'<li><button type="button" class="step-item" data-goto="{s}">'
        f'<span class="step-status" aria-hidden="true">{s}</span>'
        f'<span class="step-name">{escape(step["concept"])}</span></button></li>'
        for s, step in enumerate(chapter["steps"], 1))
    total = len(published[tab])

    return f"""<div class="chapter-scene">
<div class="chapter-aside">
<p class="chapter-kicker"><span class="chapter-count">{index + 1:02d}<span> / {total:02d}</span></span><span class="chapter-area">{escape(chapter.get("area", ""))}</span></p>
<h2 id="{title_id}">{title}</h2>
<p class="chapter-intro">{intro}</p>
<p class="chapter-understanding" hidden></p>
<div class="step-list-block">
<p class="step-list-heading" id="{title_id}-steps">Problems to fix</p>
<ol class="step-list" aria-labelledby="{title_id}-steps">{steps}</ol>
</div>
<details class="chapter-notes"><summary>Takeaway and sources</summary>
<p class="chapter-takeaway">{escape(chapter["takeaway"])}</p>
{references}
</details>
</div>
<div class="chapter-stage">
<figure class="specimen" data-exhibit><figcaption>{intro}</figcaption></figure>
</div>
</div>
<div class="step-reference">{"".join(cards)}</div>
{chapter_footer(tab, index)}"""

for index, chapter in enumerate(claims):
    n = chapter["number"]
    discipline = "data-science"
    title = escape(chapter["title"])
    series.append(f'<li data-discipline="{discipline}"><a href="#claim-{n}"><span class="contents-number">{index + 1:02d}</span><span class="contents-title">{title}</span><span class="contents-meta"><span>{escape(chapter.get("area", ""))}</span><span class="contents-fixes">{len(chapter["steps"])} fixes</span></span></a></li>')
    cards = []
    used = {}
    for s, step in enumerate(chapter["steps"], 1):
        concept, line, flaw, fix = (step[key] for key in ("concept", "line", "flaw", "fix"))
        project, path = step["project"] or (None, "")
        if project:
            used.setdefault(project, s)
        cards.append(f'''<article id="{step_anchor(discipline, n, s)}" class="step-description" data-step="{s}"><span id="step-{n}-{s}" aria-hidden="true"></span>
<h3>{escape(concept)}</h3>
<p class="understanding">{escape(line)}</p>
<p><strong>What's wrong?</strong> {escape(flaw)}</p><p class="step-fix"><strong>The fix.</strong> <span>{escape(fix)}</span></p>
{f'<p class="proof">{proof(project, path)}</p>' if project else ""}</article>''')
    strip = "".join(f'<li>{proof(key, chapter["steps"][s-1]["project"][1])}<p>{escape(chapter["steps"][s-1]["concept"])}</p></li>' for key, s in used.items())
    chapters[discipline].append(f"""<section class="chapter" id="claim-{n}" data-local-chapter="{n}" aria-labelledby="claim-title-{n}">
{book_spread(discipline, index, chapter, f"claim-title-{n}", cards, f"<ul>{strip}</ul>" if strip else "")}</section>""")

def badge(kind, label):
    return f'<span class="proof-badge proof-{kind}">{kind.capitalize()}</span> {label}'

def render_new_tab(discipline, entries):
    folder = tab_sources[discipline]
    title = disciplines[discipline]
    rows = []
    for index, chapter in enumerate(entries):
        n = chapter["number"]
        slug = f"{folder}/ch{n}"
        claim_title = escape(chapter["title"])
        series.append(f'<li data-discipline="{discipline}"><a href="#{slug}"><span class="contents-number">{index + 1:02d}</span><span class="contents-title">{claim_title}</span><span class="contents-meta"><span>{escape(chapter.get("area", ""))}</span><span class="contents-fixes">{len(chapter["steps"])} fixes</span></span></a></li>')
        cards = []
        evidence = {}
        code_url = f"tools/build_{folder}_stages.py"
        for i, step in enumerate(chapter["steps"],1):
            url = "#" + step_anchor(discipline, n, i)
            badges = []
            if step["project"]:
                key, path = step["project"]
                badges.append(badge("project",proof(key,path)))
                evidence.setdefault("Project",url)
            for course in step["courses"]:
                label = " · ".join(item for item in [course,*courses[course]] if item)
                badges.append(badge("course", escape(label)))
                evidence.setdefault("Course",url)
            badges.append(badge("demo",f'<a href="{code_url}">Built for this page</a>'))
            evidence.setdefault("Demo",url)
            related = step["also"]
            related_link = step_link(related[0].removeprefix("#"), related[1]) if related else ""
            also = f'<p class="also-in">Also in {related_link}</p>' if related_link else ""
            cards.append(f"""<article id="{step_anchor(discipline, n, i)}" class="step-description" data-step="{i}"><span id="{slug}_s{i}" aria-hidden="true"></span>
            <h3>{escape(step["concept"])}</h3>
            <p class="understanding">{escape(step["line"])}</p>
            <p><strong>What's wrong?</strong> {escape(step["flaw"])}</p><p class="step-fix"><strong>The fix.</strong> <span>{escape(step["fix"])}</span></p>
            <div class="proof-lines">{"".join(f'<p class="proof">{item}</p>' for item in badges)}</div>{also}</article>""")
        cells = "".join(f'<td><a href="{evidence[kind]}">View step</a></td>' if kind in evidence else '<td></td>' for kind in ("Project","Course","Demo"))
        rows.append(f'<tr><th scope="row"><a href="#{slug}">{claim_title}</a></th>{cells}</tr>')
        chapters[discipline].append(f"""<section class="chapter" id="{slug}" data-local-chapter="{n}"
        data-stage-folder="{folder}" aria-labelledby="{slug}-title">
        {book_spread(discipline, index, chapter, f"{slug}-title", cards)}</section>""")
    chapters[discipline].append(f"""<section class="closing" aria-labelledby="{folder}-evidence-title" id="{folder}-evidence">
    <p class="kicker">The evidence</p><h2 id="{folder}-evidence-title">{title} evidence</h2>
    <details class="closing-details"><summary>Evidence matrix</summary>
    <div class="matrix-wrap" tabindex="0" role="region" aria-label="{title} evidence matrix"><table class="evidence-table">
    <thead><tr><th scope="col">Claim</th><th scope="col">Project</th><th scope="col">Course</th><th scope="col">Demo</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div></details>
    {contacts()}</section>""")

for discipline, entries in tab_claims.items():
    render_new_tab(discipline, entries)

panels = "".join(
    f'<div id="panel-{key}" data-discipline-panel="{key}">{"".join(chapters[key])}</div>'
    for key in ("data-science", "ai", "mathematics")
)
matrix = []
for chapter in claims:
    n = chapter["number"]
    cells = []
    for key, reference in links.items():
        label = reference["label"]
        match = next((s for s, step in enumerate(chapter["steps"], 1) if step["project"] and step["project"][0] == key), None)
        cells.append(f'<td><a href="#claim-{n}/{match}" aria-label="{escape(label)} evidence">●</a></td>' if match else '<td></td>')
    matrix.append(f'<tr><th scope="row"><a href="#claim-{n}">{escape(chapter["short"])}</a></th>{"".join(cells)}</tr>')
headers = ''.join(f'<th scope="col">{escape(reference["label"])}</th>' for reference in links.values())
resume = f'<a href="{escape(profile["resume"], quote=True)}">Résumé</a>' if profile["resume"] else ''
def spotlight():
    cards = []
    for item in site["best_work"]:
        if item["step"] not in visible_steps:
            continue
        result = ""
        if item.get("result") == "metric":
            result = f'<p class="best-work-result">{recall_percent} · {recall_count} in the held-out test set</p>'
        elif item.get("result") == "route":
            search = read(data / "ai/ch3_s4.json")["data"]
            result = f'<p class="best-work-result">{search["cost"]} km · optimal route from Arad to Bucharest</p>'
        summary = result or f'<p>{escape(item["takeaway"])}</p>'
        cards.append(f'<article><h3>{escape(item["title"])}</h3>{summary}<p class="best-work-links">{step_link(item["step"], "Open")}</p></article>')
    if not cards:
        return ""
    return f'<details class="best-work" id="best-work" data-discipline-opening="data-science"><summary>Selected work</summary><div>{"".join(cards)}</div></details>'

highlight = spotlight()


def shipped_work():
    """The opening panel on the Data Science tab: a few real projects, each linked to its tile on projects.html."""
    catalog = {p["id"]: p for p in read(data / "projects.json")["projects"]}
    total = len(catalog)
    items = []
    for pid in site["spotlight"]["projects"]:
        p = catalog[pid]
        picture = f'<img src="{escape(p["image"], quote=True)}" alt="" width="96" height="72" loading="lazy">' if p.get("image") else ""
        tags = "".join(f"<span>{escape(tool)}</span>" for tool in (p.get("tools") or [])[:3])
        items.append(f'<li><a href="projects.html#{escape(pid, quote=True)}">{picture}<span class="shipped-text">'
                     f'<strong>{escape(p["title"])}</strong><span>{escape(p["hook"])}</span>'
                     f'<span class="shipped-tags">{tags}</span></span></a></li>')
    return (f'<div class="shipped" data-discipline-opening="data-science"><p class="shipped-title">{escape(site["spotlight"]["title"])}</p>'
            f'<ul>{"".join(items)}</ul><a class="shipped-all" href="projects.html">See all {total} projects <span aria-hidden="true">→</span></a></div>')


shipped = shipped_work()
name = escape(site["name"])
page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{escape(site["description"], quote=True)}">
<meta property="og:title" content="{name} · {escape(" ".join(site["headline"]), quote=True)}">
<meta property="og:image" content="https://mianiela22.github.io/mirla-s-portafolio/images/roc.png">
<title>{name} · {escape(" ".join(site["headline"]))}</title>
<meta name="theme-color" content="#ffffff">
<link rel="preload" href="fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/source-serif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="css/site.css?v={version}">
<link rel="stylesheet" href="css/query.css?v={version}">
<script type="module" src="js/main.js?v={version}"></script>
</head>
<body data-tab="data-science">
<a class="skip" href="#main">Skip to content</a>
<header class="header"><div class="shell header-content"><a class="wordmark" href="#main"><span class="wordmark-mark" aria-hidden="true">MI</span><span>{name}</span></a>
<div class="discipline-tabs" hidden>{tab_buttons}</div>
<nav aria-label="Main navigation"><a href="#claims">Contents</a><a href="projects.html">Projects</a><a href="#contact">Contact</a>{resume}</nav></div>
<div class="reading-progress" aria-hidden="true"><span></span></div></header>

<main id="main" class="shell">
<section class="opening" aria-labelledby="page-title">
<div class="opening-text">
<p class="opening-kicker" data-discipline-opening="data-science">Portfolio · Data Science</p>
<p class="opening-kicker" data-discipline-opening="ai" hidden>Portfolio · Artificial Intelligence</p>
<p class="opening-kicker" data-discipline-opening="mathematics" hidden>Portfolio · Mathematics</p>
<h1 id="page-title" data-discipline-opening="data-science">{"<br> ".join(escape(line) for line in site["headline"])}</h1>
{"".join(f'<h1 id="opening-{key}-title" data-discipline-opening="{key}" hidden>{disciplines[key]}</h1>' for key in tab_sources)}
<div class="opening-copy" data-discipline-opening="data-science">
<p class="promise">{escape(promises["data-science"])}</p>
<p class="identity">{escape(site["bio"])}</p>
<div class="opening-actions"><a class="button button-primary" href="{first_chapter("data-science")}">Start chapter one <span aria-hidden="true">→</span></a>{contacts(False)}</div></div>
{"".join(f'<div class="opening-copy" data-discipline-opening="{key}" hidden><p class="promise">{escape(promises[key])}</p><div class="opening-actions"><a class="button button-primary" href="{first_chapter(key)}">Start chapter one <span aria-hidden="true">→</span></a></div></div>' for key in tab_sources)}
</div>
<figure class="opening-result">
{shipped}
<p class="opening-art-title" data-discipline-opening="ai" hidden>The pattern in the points</p>
<p class="opening-art-title" data-discipline-opening="mathematics" hidden>Averages take shape</p>
<div class="opening-art" data-opening-art>
  <canvas hidden aria-hidden="true"></canvas>
  <div class="recall-grid" data-columns="24" aria-hidden="true" data-discipline-opening="data-science">{recall_squares}</div>
</div>
<figcaption>
<span class="opening-art-caption" data-discipline-opening="ai" hidden>Simulated two-moons observations, colored by class, with the fitted decision regions behind them.</span>
<span class="opening-art-caption" data-discipline-opening="mathematics" hidden>Each dot represents the mean of a repeated sample from the student dataset.</span>
</figcaption>
{step_link("ai/ch1_s2", "See how I tuned the model", ' data-discipline-opening="ai" hidden')}
{step_link("math/ch2_s2", "Explore the Central Limit Theorem", ' data-discipline-opening="mathematics" hidden')}</figure>
</section>
<nav class="contents" id="claims" aria-labelledby="contents-title">
<div class="contents-heading"><h2 id="contents-title">Contents</h2><p>Each chapter is one claim. Fix the problems in its chart to see the proof, then move to the next chapter.</p></div>
<ol class="contents-list">{''.join(series)}</ol>
<a class="contents-footer" href="#evidence" data-evidence-link>Evidence &amp; contact <span aria-hidden="true">↓</span></a>
</nav>
{panels}
<section class="closing" id="evidence" data-discipline-opening="data-science"><p class="kicker">The evidence</p><h2>Where I did the work.</h2>
<details class="closing-details"><summary>Evidence matrix</summary>
<div class="matrix-wrap" tabindex="0" role="region" aria-label="Evidence matrix"><table class="evidence-table">
<thead><tr><th scope="col">Claim</th>{headers}</tr></thead><tbody>{''.join(matrix)}</tbody></table></div></details>
<details class="closing-details"><summary>More projects</summary>
<ul class="more-work"><li>Conlingo with OneHope · Technical lead on an AI (Node.js, Supabase, OpenAI API, React) that gives ministry teams instant cultural context.</li>
<li>Mazapan School · Built the school's database and its referral and discipline app, with a phone view for teachers in English and Spanish.</li>
<li>RA manual chatbot · An AI chatbot that answers questions from the resident assistant manual.</li>
<li>Starby accountability bot · A Gemini-powered GroupMe bot that checks in on your goals and schedules its own reminders.</li>
<li>YouTube channel autopilot · AI content, automatic publishing and analytics reports across three channels.</li>
<li>WalkTogether · A full-stack social Bible-reading app with streaks, goals, push reminders and a garden that grows as you read.</li>
<li>LegoWorld · Founder, web developer, marketer and database builder for the team: analyzed the company's data and built the parent web app for its LEGO robotics program.</li>
<li>Miscio student-inquiry chatbot · Tuned tone and length using ranked staff feedback.</li>
<li><a href="https://github.com/mianiela22/honduras-prospera">Honduras: El Costo de la Vida</a> · A browser game about raising a family on a Honduran budget.</li>
<li>Memory-science flashcard app</li><li>Smart to-do app</li></ul></details>
<p class="deeper">Want to go deeper? See the <a href="#ai">AI</a> and <a href="#math">Mathematics</a> tabs, or browse all <a href="projects.html">projects and tools</a>.</p>
<h3>What I'm learning next</h3><p>{escape(site["learning"])}</p></section>
<section class="contact" id="contact"><p class="kicker">Contact</p><h2>If any of this is useful to your team, I'd like to talk.</h2>{contacts()}<p class="source-note"><a href="https://github.com/mianiela22/mirla-s-portafolio">View the portfolio source ↗</a></p></section>
</main>
<footer class="shell footer"><span>Built with HTML, D3 and sql.js. Every number on this page comes from code in my repos.</span><a href="https://github.com/mianiela22/mirla-s-portafolio">View source ↗</a></footer>
</body></html>
'''
(root / "index.html").write_text(page, encoding="utf-8")
import build_projects_page  # noqa: E402,F401  writes projects.html
