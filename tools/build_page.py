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
missed = recall["denominator"] - recall["numerator"]
recall_squares = '<i></i>' * recall["numerator"] + '<i class="missed"></i>' * missed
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

disciplines = {"data-science": "Why hire me", "ai": "AI", "mathematics": "Mathematics"}
tab_sources = {"ai": "ai", "mathematics": "math"}
tab_claims = {key: json.loads((data / directory / "claims.json").read_text()) for key, directory in tab_sources.items()}
courses = json.loads((data / "courses.json").read_text())
promises = {
    "ai": "See how I evaluate models, search for better answers, and work with language.",
    "mathematics": "The math behind the models. Six chapters, each one a wrong answer made right.",
}
series = []
chapters = {discipline: [] for discipline in disciplines}
tab_buttons = "".join(
    f'<button type="button" id="tab-{key}" data-discipline-tab="{key}" aria-controls="panel-{key}">{label}</button>'
    for key, label in disciplines.items()
)
for n, chapter in enumerate(claims, 1):
    discipline = "data-science"
    title = escape(chapter["title"])
    series.append(f'<li data-discipline="{discipline}"><a href="#claim-{n}"><span>{title}</span><span class="fix-count">{len(chapter["steps"])} fixes</span></a></li>')
    cards = []
    used = {}
    for s, (concept, line, flaw, fix, project, path) in enumerate(chapter["steps"], 1):
        used.setdefault(project, s)
        cards.append(f'''<article id="step-{n}-{s}" class="step-card" data-step="{s}" data-stage-label="{escape(chapter["stage_labels"][s], quote=True)}">
<h3>{escape(concept)}</h3>
<p class="understanding">{escape(line)}</p>
<p><strong>What's wrong?</strong> {escape(flaw)}</p><p class="step-fix"><strong>The fix.</strong> <span>{escape(fix)}</span></p>
<div class="step-code"></div><p class="proof">Where I did this · {proof(project, path)}</p></article>''')
    strip = "".join(f'<li>{proof(key, chapter["steps"][s-1][-1])}<p>{escape(chapter["steps"][s-1][0])}</p></li>' for key, s in used.items())
    chapters[discipline].append(f'''<section class="chapter" id="claim-{n}" data-chapter="{n}" data-stage-label="{escape(chapter["stage_labels"][0], quote=True)}" aria-labelledby="claim-title-{n}">
<div class="chapter-grid"><div class="pin">
<p class="problem-count" aria-live="polite"></p>
<h2 id="claim-title-{n}">{title}</h2><p class="chapter-understanding" aria-live="polite">{escape(chapter["intro"])}</p>
<figure class="specimen" data-exhibit><figcaption>{escape(chapter["intro"])}</figcaption></figure>
</div><div class="steps">{''.join(cards)}</div></div>
<aside class="proof-strip"><p class="takeaway">{escape(chapter["takeaway"])}</p><ul>{strip}</ul></aside></section>''')
def badge(kind, label):
    return f'<span class="proof-badge proof-{kind}">{kind.capitalize()}</span> {label}'

def render_new_tab(discipline, entries, offset):
    folder = tab_sources[discipline]
    title = disciplines[discipline]
    rows = []
    training_ready = folder != "ai" or json.loads((data / "ai/ch2_s0.json").read_text())["kind"] != "placeholder"
    visible = [(n, chapter) for n, chapter in enumerate(entries, 1) if n != 2 or training_ready]
    for n, chapter in visible:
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
            if related and related[0].startswith("#ai/ch2") and json.loads((data / "ai/ch2_s0.json").read_text())["kind"] == "placeholder":
                related = None
            also = f'<p class="also-in">Also in <a href="{related[0]}">{escape(related[1])}</a></p>' if related else ""
            cards.append(f"""<article id="{slug}_s{i}" class="step-card" data-step="{i}" data-stage-label="{escape(chapter["stage_labels"][i], quote=True)}">
            <h3>{escape(step["concept"])}</h3>
            <p class="understanding">{escape(step["line"])}</p>
            <p><strong>What's wrong?</strong> {escape(step["flaw"])}</p><p class="step-fix"><strong>The fix.</strong> <span>{escape(step["fix"])}</span></p>
            <div class="step-code"></div><div class="proof-lines">{"".join(f'<p class="proof">{item}</p>' for item in badges)}</div>{also}</article>""")
        cells = "".join(f'<td><a href="{evidence[kind]}">View step</a></td>' if kind in evidence else '<td>—</td>' for kind in ("Project","Course","Demo"))
        rows.append(f'<tr><th scope="row"><a href="#{slug}">{claim_title}</a></th>{cells}</tr>')
        chapters[discipline].append(f"""<section class="chapter" id="{slug}" data-chapter="{offset+n}" data-local-chapter="{n}"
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

<main id="main" class="shell">
<section class="opening" aria-labelledby="page-title">
<div class="opening-copy" data-discipline-opening="data-science"><h1 id="page-title">Why should<br> you hire me?</h1>
<p class="identity">Mirla Irias · M.S. in Data Science, Rice University · B.S. in Mathematics and B.S. in Data Science and AI, University of Miami · from Honduras · looking for a summer 2027 data science internship.</p>
{contacts()}
<p class="promise">Seven things I can do. For each one, scroll and watch me do it on real data.</p>
<a class="start" href="#claim-1">Start exploring <span aria-hidden="true">↓</span></a></div>
{"".join(f'<div class="opening-copy" data-discipline-opening="{key}" hidden><h1 id="opening-{key}-title">{disciplines[key]}</h1><p class="promise">{escape(promises[key])}</p>{contacts()}<a class="start" href="#{tab_sources[key]}/ch1">Start exploring <span aria-hidden="true">↓</span></a></div>' for key in tab_sources)}
<div class="index" id="claims">
<figure class="opening-result">
<div class="result-heading" data-discipline-opening="data-science"><strong>{recall_percent}</strong><span>First-semester recall</span></div>
<p class="opening-art-title" data-discipline-opening="ai" hidden>The pattern in the points</p>
<p class="opening-art-title" data-discipline-opening="mathematics" hidden>Averages take shape</p>
<div class="opening-art" data-opening-art>
  <canvas hidden aria-hidden="true"></canvas>
  <div class="recall-grid" data-columns="24" aria-hidden="true" data-discipline-opening="data-science">{recall_squares}</div>
</div>
<div class="recall-legend" data-discipline-opening="data-science"><span><i aria-hidden="true"></i>{recall["numerator"]} caught</span><span><i class="missed" aria-hidden="true"></i>{missed} missed</span></div>
<figcaption>
<span data-discipline-opening="data-science">My first-semester model caught {recall_count} at-risk students in the held-out test set.</span>
<span class="opening-art-caption" data-discipline-opening="ai" hidden>Simulated two-moons observations, colored by class, with the fitted decision regions behind them.</span>
<span class="opening-art-caption" data-discipline-opening="mathematics" hidden>Each dot represents the mean of a repeated sample from the student dataset.</span>
</figcaption>
<a href="#step-3-1" data-discipline-opening="data-science">See how I measured it <span aria-hidden="true">↗</span></a>
<a href="#ai/ch1_s2" data-discipline-opening="ai" hidden>See how I tuned the model <span aria-hidden="true">↗</span></a>
<a href="#math/ch2_s2" data-discipline-opening="mathematics" hidden>Explore the Central Limit Theorem <span aria-hidden="true">↗</span></a></figure>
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
