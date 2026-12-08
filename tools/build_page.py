"""Build the complete, readable no-JavaScript HTML from claim and profile data."""
from html import escape
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = root / "data"
claims = json.loads((data / "claims.json").read_text())
profile = json.loads((data / "profile.json").read_text())
verification = json.loads((data / "verification.json").read_text())
recall = next(metric for metric in verification["metrics"] if metric["label"] == "After semester 1 recall")
recall_percent = f'{recall["value"]:.0%}'
recall_count = f'{recall["numerator"]:,} of {recall["denominator"]:,}'
links = {
    "dropout": ("Student Dropout Prediction", "student-dropout-prediction"),
    "bible": ("Bible NLP Analysis", "bible-nlp-analysis"),
    "course": ("Data Science Through Survivor", "Data_Science_For_Everyone"),
    "site": ("This portfolio", "mirla-s-portafolio"),
    "rice": ("Rice AI workshops", None),
}

def proof(key, path=""):
    title, repo = links[key]
    if not repo:
        return escape(title)
    branch = "survivor-data-module" if key == "course" else "main"
    url = f"https://github.com/mianiela22/{repo}" + (f"/blob/{branch}/{path}" if path else "")
    return f'<a href="{escape(url, quote=True)}" target="_blank" rel="noopener noreferrer">{escape(title)} <span aria-hidden="true">↗</span></a>'

def contacts():
    buttons = [("Email", f'mailto:{profile["email"]}' if profile["email"] else None),
               ("LinkedIn", profile["linkedin"]), ("Résumé", profile["resume"]), ("GitHub", profile["github"])]
    return '<div class="actions">' + ''.join(
        f'<a class="button{(' contact-primary' if title == 'Email' else '')}" href="{escape(url, quote=True)}">{title} <span aria-hidden="true">↗</span></a>'
        for title, url in buttons if url) + '</div>'

disciplines = {"mathematics": "Mathematics", "data-science": "Data Science", "ai": "AI"}
tab_sources = {"ai": "ai", "mathematics": "math"}
tab_claims = {key: json.loads((data / directory / "claims.json").read_text()) for key, directory in tab_sources.items()}
courses = json.loads((data / "courses.json").read_text())
promises = {
    "ai": "Five things I understand about how AI works. For each one, scroll and watch a broken model get fixed.",
    "mathematics": "The math behind the models. Six chapters, each one a wrong answer made right.",
}
series = []
chapters = {discipline: [] for discipline in disciplines}
tab_buttons = "".join(
    f'<button type="button" id="tab-{key}" data-discipline-tab="{key}" aria-controls="panel-{key}">{label}</button>'
    for key, label in disciplines.items()
)
rail = []
total = len(claims)
for n, chapter in enumerate(claims, 1):
    discipline = "data-science"
    title = escape(chapter["title"])
    area = escape(chapter["area"])
    series.append(f'<li data-discipline="{discipline}"><a href="#claim-{n}"><span class="index-number">{n:02}</span><span>{title}</span><span class="index-arrow" aria-hidden="true">↗</span></a></li>')
    rail.append(f'<a data-discipline="{discipline}" href="#claim-{n}" aria-label="{title}" title="{title}"><span></span></a>')
    cards = []
    used = {}
    for s, (concept, line, flaw, fix, project, path) in enumerate(chapter["steps"], 1):
        used.setdefault(project, s)
        cards.append(f'''<article id="step-{n}-{s}" class="step-card" data-step="{s}" data-stage-label="{escape(chapter["stage_labels"][s], quote=True)}">
<p class="kicker">Step {s:02}</p><h3>{escape(concept)}</h3>
<p class="understanding">{escape(line)}</p>
<p><strong>What's wrong?</strong> {escape(flaw)}</p><p><strong>The fix.</strong> {escape(fix)}</p>
<div class="step-code"></div><p class="proof">Where I did this · {proof(project, path)}</p></article>''')
    strip = "".join(f'<li>{proof(key, chapter["steps"][s-1][-1])}<p>{escape(chapter["steps"][s-1][0])}</p></li>' for key, s in used.items())
    chapters[discipline].append(f'''<section class="chapter" id="claim-{n}" data-chapter="{n}" data-stage-label="{escape(chapter["stage_labels"][0], quote=True)}" aria-labelledby="claim-title-{n}">
<div class="chapter-grid"><div class="pin">
<p class="kicker">Claim {n:02} / {total:02} <span>· {area}</span></p>
<h2 id="claim-title-{n}">{title}</h2><p class="chapter-understanding" aria-live="polite">{escape(chapter["intro"])}</p>
<figure class="specimen" data-exhibit><figcaption>{escape(chapter["intro"])}</figcaption></figure>
</div><div class="steps">{''.join(cards)}</div></div>
<aside class="proof-strip"><p class="takeaway">{escape(chapter["takeaway"])}</p><h3>Project evidence</h3><ul>{strip}</ul></aside></section>''')
def badge(kind, label):
    return f'<span class="proof-badge proof-{kind}">{kind.capitalize()}</span> {label}'

def render_new_tab(discipline, entries, offset):
    folder = tab_sources[discipline]
    title = disciplines[discipline]
    rows = []
    for n, chapter in enumerate(entries, 1):
        slug = f"{folder}/ch{n}"
        claim_title = escape(chapter["title"])
        series.append(f'<li data-discipline="{discipline}"><a href="#{slug}"><span class="index-number">{n:02}</span><span>{claim_title}</span><span class="index-arrow" aria-hidden="true">↗</span></a></li>')
        rail.append(f'<a data-discipline="{discipline}" href="#{slug}" aria-label="{claim_title}" title="{claim_title}"><span></span></a>')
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
            if folder != "ai" or n != 2:
                badges.append(badge("demo",f'<a href="{code_url}">Built for this page</a>'))
                evidence.setdefault("Demo",url)
            # Training has no demo proof until measured results exist.
            if not badges:
                badges.append('<span class="proof-pending">Course details pending</span>')
            also = f'<p class="also-in">Also in <a href="{step["also"][0]}">{escape(step["also"][1])}</a></p>' if step["also"] else ""
            cards.append(f"""<article id="{slug}_s{i}" class="step-card" data-step="{i}" data-stage-label="{escape(chapter["stage_labels"][i], quote=True)}">
            <p class="kicker">Step {i:02}</p><h3>{escape(step["concept"])}</h3>
            <p class="understanding">{escape(step["line"])}</p>
            <p><strong>What's wrong?</strong> {escape(step["flaw"])}</p><p><strong>The fix.</strong> {escape(step["fix"])}</p>
            <div class="step-code"></div><div class="proof-lines">{"".join(f'<p class="proof">{item}</p>' for item in badges)}</div>{also}</article>""")
        cells = "".join(f'<td><a href="{evidence[kind]}">View step</a></td>' if kind in evidence else '<td>—</td>' for kind in ("Project","Course","Demo"))
        rows.append(f'<tr><th scope="row"><a href="#{slug}">{claim_title}</a></th>{cells}</tr>')
        chapters[discipline].append(f"""<section class="chapter" id="{slug}" data-chapter="{offset+n}" data-local-chapter="{n}"
        data-stage-folder="{folder}" data-stage-label="{escape(chapter["stage_labels"][0],quote=True)}" aria-labelledby="{slug}-title">
        <div class="chapter-grid"><div class="pin"><p class="kicker">{title} · Claim {n} of {len(entries)} <span>· {escape(chapter["area"])}</span></p>
        <h2 id="{slug}-title">{claim_title}</h2><p class="chapter-understanding" aria-live="polite">{escape(chapter["intro"])}</p>
        <figure class="specimen" data-exhibit><figcaption>{escape(chapter["intro"])}</figcaption></figure>
        </div><div class="steps">{"".join(cards)}</div></div>
        <aside class="proof-strip"><p class="takeaway">{escape(chapter["takeaway"])}</p></aside></section>""")
    chapters[discipline].append(f"""<section class="closing" aria-labelledby="{folder}-evidence-title" id="{folder}-evidence">
    <p class="kicker">The evidence</p><h2 id="{folder}-evidence-title">{title} evidence</h2>
    <div class="matrix-wrap" tabindex="0" role="region" aria-label="{title} evidence matrix"><table class="evidence-table">
    <thead><tr><th scope="col">Claim</th><th scope="col">Project</th><th scope="col">Course</th><th scope="col">Demo</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>
    {contacts()}</section>""")

offset = len(claims)
for discipline, entries in tab_claims.items():
    render_new_tab(discipline, entries, offset)
    offset += len(entries)

panels = "".join(
    f'<div id="panel-{key}" data-discipline-panel="{key}">{"".join(chapters[key])}</div>'
    for key in ("data-science", "ai", "mathematics")
)
matrix = []
for n, chapter in enumerate(claims, 1):
    cells = []
    for key, (label, _repo) in links.items():
        match = next((s for s, step in enumerate(chapter["steps"], 1) if step[4] == key), None)
        cells.append(f'<td><a href="#step-{n}-{match}" aria-label="{escape(label)} evidence">●</a></td>' if match else '<td>—</td>')
    matrix.append(f'<tr><th scope="row"><a href="#claim-{n}">{escape(chapter["short"])}</a></th>{"".join(cells)}</tr>')
headers = ''.join(f'<th scope="col">{escape(label)}</th>' for label, _ in links.values())
resume = f'<a href="{escape(profile["resume"], quote=True)}">Résumé</a>' if profile["resume"] else ''
page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Mirla Irias, M.S. Data Science at Rice University, seeking a summer 2027 data science internship. Explore seven claims on real data.">
<meta property="og:title" content="Mirla Irias · Why should you hire me?">
<meta property="og:image" content="https://mianiela22.github.io/mirla-s-portafolio/images/roc.png">
<title>Mirla Irias · Why should you hire me?</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono&family=Source+Serif+4:wght@600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/site.css">
<link rel="stylesheet" href="css/query.css">
<script type="module" src="js/main.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="header"><div class="shell header-content"><a class="wordmark" href="#main">Mirla Irias</a>
<div class="discipline-tabs" hidden>{tab_buttons}</div>
<nav aria-label="Main navigation"><a href="#claims">Claims</a><a href="#contact">Contact</a>{resume}</nav></div></header>
<nav class="rail" aria-label="Chapter progress">{''.join(rail)}</nav><div class="mobile-progress" aria-hidden="true"><span></span></div>
<main id="main" class="shell">
<section class="opening" aria-labelledby="page-title">
<div class="opening-copy" data-discipline-opening="data-science"><h1 id="page-title">Why should<br> you hire me?</h1>
<p class="identity">Mirla Irias · M.S. in Data Science, Rice University · B.S. in Mathematics and B.S. in Data Science and AI, University of Miami · from Honduras · looking for a summer 2027 data science internship.</p>
{contacts()}
<p class="promise">Seven things I can do. For each one, scroll and watch me do it on real data.</p>
<a class="start" href="#claim-1">Start exploring <span aria-hidden="true">↓</span></a></div>
{"".join(f'<div class="opening-copy" data-discipline-opening="{key}" hidden><h1>{disciplines[key]}</h1><p class="promise">{escape(promises[key])}</p>{contacts()}<a class="start" href="#{tab_sources[key]}/ch1">Start exploring <span aria-hidden="true">↓</span></a></div>' for key in tab_sources)}
<div class="index" id="claims">
<div class="opening-result" data-discipline-opening="data-science"><p class="kicker">Featured result</p>
<p>My first-semester model caught <strong>{recall_percent}</strong> of at-risk students in the held-out test set ({recall_count}).</p>
<a href="#step-3-1">See how I measured it <span aria-hidden="true">↗</span></a></div>
<h2 class="kicker">Claims</h2>
<ol aria-label="Portfolio claims">{''.join(series)}</ol><a class="index-footer" href="#evidence" data-evidence-link>Evidence &amp; contact <span aria-hidden="true">↘</span></a></div>
</section>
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
<h3>What I'm learning next</h3><p>{escape(profile["learning"])}</p></section>
<section class="contact" id="contact"><p class="kicker">Contact</p><h2>If any of this is useful to your team, I'd like to talk.</h2>{contacts()}</section>
</main>
<footer class="shell footer"><span>Built with HTML, D3 and sql.js. Every number on this page comes from code in my repos.</span><a href="https://github.com/mianiela22/mirla-s-portafolio">View source ↗</a></footer>
</body></html>
'''
(root / "index.html").write_text(page, encoding="utf-8")
