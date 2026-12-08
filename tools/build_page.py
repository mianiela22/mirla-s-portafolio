"""Build the complete, readable no-JavaScript HTML from claim and profile data."""
from html import escape
import json
from content import DATA as data, ROOT as root, chapter_anchor, published_chapters, read, step_anchor, write_indexes

site = read(data / "site.json")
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
visible_steps = {step_anchor(tab, chapter["number"], i)
                 for tab, entries in published.items() for chapter in entries
                 for i in range(1, len(chapter["steps"]) + 1)}
def first_chapter(tab):
    entries = published[tab]
    return "#" + chapter_anchor(tab, entries[0]["number"]) if entries else "#contact"

def step_link(step, label, attrs=""):
    if step not in visible_steps:
        return ""
    return f'<a href="#{escape(step, quote=True)}"{attrs}>{escape(label)} <span aria-hidden="true">↗</span></a>'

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

def contacts():
    buttons = [("Email", f'mailto:{profile["email"]}' if profile["email"] else None),
               ("LinkedIn", profile["linkedin"]), ("Résumé", profile["resume"]), ("GitHub", profile["github"])]
    return '<div class="actions">' + ''.join(
        f'<a class="button{(' contact-primary' if title == 'Email' else '')}" href="{escape(url, quote=True)}">{title} <span aria-hidden="true">↗</span></a>'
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
for chapter in claims:
    n = chapter["number"]
    discipline = "data-science"
    title = escape(chapter["title"])
    series.append(f'<li data-discipline="{discipline}"><a href="#claim-{n}"><span>{title}</span><span class="fix-count">{len(chapter["steps"])} fixes</span></a></li>')
    cards = []
    used = {}
    for s, step in enumerate(chapter["steps"], 1):
        concept, line, flaw, fix = (step[key] for key in ("concept", "line", "flaw", "fix"))
        project, path = step["project"] or (None, "")
        if project:
            used.setdefault(project, s)
        cards.append(f'''<article id="step-{n}-{s}" class="step-card" data-step="{s}" data-stage-label="{escape(chapter["stage_labels"][s], quote=True)}">
<h3>{escape(concept)}</h3>
<p class="understanding">{escape(line)}</p>
<p><strong>What's wrong?</strong> {escape(flaw)}</p><p class="step-fix"><strong>The fix.</strong> <span>{escape(fix)}</span></p>
<div class="step-code"></div>{f'<p class="proof">Where I did this · {proof(project, path)}</p>' if project else ""}</article>''')
    strip = "".join(f'<li>{proof(key, chapter["steps"][s-1]["project"][1])}<p>{escape(chapter["steps"][s-1]["concept"])}</p></li>' for key, s in used.items())
    chapters[discipline].append(f'''<section class="chapter" id="claim-{n}" data-local-chapter="{n}" data-stage-label="{escape(chapter["stage_labels"][0], quote=True)}" aria-labelledby="claim-title-{n}">
<div class="chapter-grid"><div class="pin">
<p class="problem-count" aria-live="polite"></p>
<h2 id="claim-title-{n}">{title}</h2><p class="chapter-understanding" aria-live="polite">{escape(chapter["intro"])}</p>
<figure class="specimen" data-exhibit><figcaption>{escape(chapter["intro"])}</figcaption></figure>
</div><div class="steps">{''.join(cards)}</div></div>
<aside class="proof-strip"><p class="takeaway">{escape(chapter["takeaway"])}</p><ul>{strip}</ul></aside></section>''')
def badge(kind, label):
    return f'<span class="proof-badge proof-{kind}">{kind.capitalize()}</span> {label}'

def render_new_tab(discipline, entries):
    folder = tab_sources[discipline]
    title = disciplines[discipline]
    rows = []
    for chapter in entries:
        n = chapter["number"]
        slug = f"{folder}/ch{n}"
        claim_title = escape(chapter["title"])
        series.append(f'<li data-discipline="{discipline}"><a href="#{slug}"><span>{claim_title}</span><span class="fix-count">{len(chapter["steps"])} fixes</span></a></li>')
        cards = []
        evidence = {}
        code_url = f"tools/build_{folder}_stages.py"
        for i, step in enumerate(chapter["steps"],1):
            url = f"#{slug}_s{i}"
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
            cards.append(f"""<article id="{slug}_s{i}" class="step-card" data-step="{i}" data-stage-label="{escape(chapter["stage_labels"][i], quote=True)}">
            <h3>{escape(step["concept"])}</h3>
            <p class="understanding">{escape(step["line"])}</p>
            <p><strong>What's wrong?</strong> {escape(step["flaw"])}</p><p class="step-fix"><strong>The fix.</strong> <span>{escape(step["fix"])}</span></p>
            <div class="step-code"></div><div class="proof-lines">{"".join(f'<p class="proof">{item}</p>' for item in badges)}</div>{also}</article>""")
        cells = "".join(f'<td><a href="{evidence[kind]}">View step</a></td>' if kind in evidence else '<td>—</td>' for kind in ("Project","Course","Demo"))
        rows.append(f'<tr><th scope="row"><a href="#{slug}">{claim_title}</a></th>{cells}</tr>')
        chapters[discipline].append(f"""<section class="chapter" id="{slug}" data-local-chapter="{n}"
        data-stage-folder="{folder}" data-stage-label="{escape(chapter["stage_labels"][0],quote=True)}" aria-labelledby="{slug}-title">
        <div class="chapter-grid"><div class="pin"><p class="problem-count" aria-live="polite"></p>
        <h2 id="{slug}-title">{claim_title}</h2><p class="chapter-understanding" aria-live="polite">{escape(chapter["intro"])}</p>
        <figure class="specimen" data-exhibit><figcaption>{escape(chapter["intro"])}</figcaption></figure>
        </div><div class="steps">{"".join(cards)}</div></div>
        <aside class="proof-strip"><p class="takeaway">{escape(chapter["takeaway"])}</p></aside></section>""")
    chapters[discipline].append(f"""<section class="closing" aria-labelledby="{folder}-evidence-title" id="{folder}-evidence">
    <p class="kicker">The evidence</p><h2 id="{folder}-evidence-title">{title} evidence</h2>
    <div class="matrix-wrap" tabindex="0" role="region" aria-label="{title} evidence matrix"><table class="evidence-table">
    <thead><tr><th scope="col">Claim</th><th scope="col">Project</th><th scope="col">Course</th><th scope="col">Demo</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>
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
        cells.append(f'<td><a href="#step-{n}-{match}" aria-label="{escape(label)} evidence">●</a></td>' if match else '<td>—</td>')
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
        references = [step_link(item["step"], "Open exhibit")]
        if item.get("project"):
            references.append(proof(*item["project"]))
        if item.get("data"):
            label, url = item["data"]
            references.append(f'<a href="{escape(url, quote=True)}" data-evidence-url>{escape(label)}</a>')
        if item.get("code"):
            references.append(f'<a href="{escape(item["code"], quote=True)}">Reproduction code</a>')
        if item.get("result") == "metric":
            references.append(f'<a href="#verify" data-metric="{escape(featured["metric"], quote=True)}">Verify in SQL</a>')
        cards.append(f'<article><h3>{escape(item["title"])}</h3>{result}<p>{escape(item["takeaway"])}</p><p class="best-work-links">{"".join(references)}</p></article>')
    if not cards:
        return ""
    return f'<section class="best-work" id="best-work" data-discipline-opening="data-science"><h2>{escape(featured["browse_label"])}</h2><div>{"".join(cards)}</div></section>'

highlight = spotlight()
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
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono&family=Source+Serif+4:wght@600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/site.css">
<link rel="stylesheet" href="css/query.css">
<script type="module" src="js/main.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="header"><div class="shell header-content"><a class="wordmark" href="#main">{name}</a>
<div class="discipline-tabs" hidden>{tab_buttons}</div>
<nav aria-label="Main navigation"><a href="#claims">Claims</a><a href="#contact">Contact</a>{resume}</nav></div></header>

<main id="main" class="shell">
<section class="opening" aria-labelledby="page-title">
<div class="opening-copy" data-discipline-opening="data-science"><h1 id="page-title">{"<br> ".join(escape(line) for line in site["headline"])}</h1>
<p class="identity">{escape(site["bio"])}</p>
{contacts()}
<p class="promise">{escape(promises["data-science"])}</p>
{f'<a class="button best-work-cta" href="#best-work">{escape(featured["browse_label"])}</a>' if highlight else ""}
<a class="start" href="{first_chapter("data-science")}">Start exploring <span aria-hidden="true">↓</span></a></div>
{"".join(f'<div class="opening-copy" data-discipline-opening="{key}" hidden><h1 id="opening-{key}-title">{disciplines[key]}</h1><p class="promise">{escape(promises[key])}</p>{contacts()}<a class="start" href="{first_chapter(key)}">Start exploring <span aria-hidden="true">↓</span></a></div>' for key in tab_sources)}
<div class="index" id="claims">
<figure class="opening-result">
<div class="result-heading" data-discipline-opening="data-science"><strong>{recall_percent}</strong><span>{escape(featured["label"])}</span></div>
<p class="opening-art-title" data-discipline-opening="ai" hidden>The pattern in the points</p>
<p class="opening-art-title" data-discipline-opening="mathematics" hidden>Averages take shape</p>
<div class="opening-art" data-opening-art>
  <canvas hidden aria-hidden="true"></canvas>
  <div class="recall-grid" data-columns="24" aria-hidden="true" data-discipline-opening="data-science">{recall_squares}</div>
</div>
<div class="recall-legend" data-discipline-opening="data-science"><span><i aria-hidden="true"></i>{recall["numerator"]} caught</span><span><i class="missed" aria-hidden="true"></i>{missed} missed</span></div>
<figcaption>
<span data-discipline-opening="data-science">{escape(featured["caption"].format(caught=recall["numerator"], total=recall["denominator"]))}</span>
<span class="opening-art-caption" data-discipline-opening="ai" hidden>Simulated two-moons observations, colored by class, with the fitted decision regions behind them.</span>
<span class="opening-art-caption" data-discipline-opening="mathematics" hidden>Each dot represents the mean of a repeated sample from the student dataset.</span>
</figcaption>
{step_link(featured["step"], featured["link_label"], ' data-discipline-opening="data-science"')}
{step_link("ai/ch1_s2", "See how I tuned the model", ' data-discipline-opening="ai" hidden')}
{step_link("math/ch2_s2", "Explore the Central Limit Theorem", ' data-discipline-opening="mathematics" hidden')}</figure>
<h2 class="kicker">Claims</h2>
<ol aria-label="Portfolio claims">{''.join(series)}</ol><a class="index-footer" href="#evidence" data-evidence-link>Evidence &amp; contact <span aria-hidden="true">↘</span></a></div>
</section>
{highlight}
{panels}
<section class="closing" id="evidence" data-discipline-opening="data-science"><p class="kicker">The evidence</p><h2>Where I did the work.</h2>
<div class="matrix-wrap" tabindex="0" role="region" aria-label="Evidence matrix"><table class="evidence-table">
<thead><tr><th scope="col">Claim</th>{headers}</tr></thead><tbody>{''.join(matrix)}</tbody></table></div>
<h3>More work</h3>
<ul class="more-work"><li>OneHope AI localization · Technical co-lead on an assistant for culturally adapting children's books.</li>
<li>Miscio student-inquiry chatbot · Tuned tone and length using ranked staff feedback.</li>
<li><a href="https://github.com/mianiela22/honduras-prospera">Honduras: El Costo de la Vida</a> · A browser game about raising a family on a Honduran budget.</li>
<li>Study flashcard app</li><li>Smart to-do app</li></ul>
<p class="deeper">Want to go deeper? See the <a href="#ai">AI</a> and <a href="#math">Mathematics</a> tabs.</p>
<h3>What I'm learning next</h3><p>{escape(site["learning"])}</p></section>
<section class="contact" id="contact"><p class="kicker">Contact</p><h2>If any of this is useful to your team, I'd like to talk.</h2>{contacts()}</section>
</main>
<footer class="shell footer"><span>Built with HTML, D3 and sql.js. Every number on this page comes from code in my repos.</span><a href="https://github.com/mianiela22/mirla-s-portafolio">View source ↗</a></footer>
</body></html>
'''
(root / "index.html").write_text(page, encoding="utf-8")
