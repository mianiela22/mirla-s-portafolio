"""Build projects.html, the separate page for general projects and tools, from data/projects.json."""
from collections import Counter
from hashlib import sha256
from html import escape

from content import DATA as data, ROOT as root, asset_version, read

site = read(data / "site.json")
version = asset_version()
catalog = read(data / "projects.json")
contact = site["contact"]
name = escape(site["name"])
groups = catalog["profile"]["skill_groups"]

# Each category has an Okabe-Ito color in css/site.css (.tile[data-category] and friends).
CATEGORIES = {
    "data-science": "Data science", "ml": "AI & LLM apps", "client": "Client work",
    "teaching": "Teaching", "app": "Apps & games",
}
ACRONYMS = {"ai", "nlp", "sql", "pwa"}
display = {tool.lower(): tool for tools in groups.values() for tool in tools}


def label(skill):
    if skill in display:
        return display[skill]
    return skill.upper() if skill in ACRONYMS else skill[:1].upper() + skill[1:]


def attr(value):
    return escape(str(value), quote=True)


def chips(items):
    return '<ul class="chips">' + "".join(f"<li>{escape(item)}</li>" for item in items) + "</ul>"


def pattern(project_id):
    """A fixed 8x4 square pattern per project, so every tile has its own fingerprint."""
    bits = sha256(project_id.encode()).digest()
    return '<span class="tile-art" aria-hidden="true">' + "".join(
        f'<i class="l{bits[index] % 4}"></i>' for index in range(32)) + "</span>"


def wide(image):
    return image["width"] > image["height"]


def shots(project):
    """Front preview, decorative (the back has the labelled gallery): three phone screens,
    or the first screen alone when it is a wide desktop shot."""
    images = project["images"]
    chosen = images[:1] if wide(images[0]) else images[:3]
    return f'<span class="tile-shots{" is-wide" if wide(images[0]) else ""}" aria-hidden="true">' + "".join(
        f'<img src="{attr(i["src"])}" alt="" width="{i["width"]}" height="{i["height"]}" loading="lazy">'
        for i in chosen) + "</span>"


def gallery(project):
    items = "".join(
        f'<li{' class="is-wide"' if wide(i) else ""}><a href="{attr(i["src"])}" data-shot><img src="{attr(i["src"])}" alt="{attr(i["alt"])}" width="{i["width"]}" height="{i["height"]}" loading="lazy"></a></li>'
        for i in project["images"])
    return f'<p class="tile-gallery-label">Screens <span>{len(project["images"])}</span></p><ul class="tile-gallery">{items}</ul>'


def visual(project):
    """The tile's picture (screens, or the square pattern) with the languages and tools used laid over it."""
    art = shots(project) if project.get("images") else pattern(project["id"])
    tags = project.get("tools") or []
    if not tags:
        return art
    chips = "".join(f'<span>{escape(tool)}</span>' for tool in tags)
    return (f'<span class="tile-visual">{art}<span class="tile-tags">'
            f'<span class="visually-hidden">Built with: </span>{chips}</span></span>')


def link(url, text):
    return f'<a href="{attr(url)}">{text} <span aria-hidden="true">↗</span></a>'


projects = catalog["projects"]
# data/projects.json lists projects in order of relevance to data science roles; the page keeps that order.
ordered = list(projects)
counts = Counter(p.get("category") for p in projects)
skill_use = Counter(skill for p in projects for skill in p["skills"])


def tile(index, project):
    category = project.get("category", "")
    number = f"{index:02d}"
    meta = [CATEGORIES.get(category, "")] + ([str(project["year"])] if project.get("year") else [])
    links = []
    if project.get("github"):
        links.append(link(project["github"], "Code"))
    if project.get("writeup"):
        same_repo = project["writeup"].split("#")[0] == (project.get("github") or "")
        links.append(link(project["writeup"], "Read more" if same_repo else "Write-up"))
    links += [link(item["url"], escape(item["label"])) for item in project.get("links", [])]
    result = (project.get("case_study") or {}).get("result")
    role = project.get("role")
    pid = attr(project["id"])
    title = escape(project["title"])
    badge = '<span class="tile-badge">Featured</span>' if project.get("featured") else "<span></span>"
    return f'''<li class="tile" id="{pid}" data-category="{attr(category)}" data-skills="{attr("|".join(project["skills"]))}">
<div class="tile-inner">
<button type="button" class="tile-face tile-front" aria-expanded="false" aria-controls="{pid}-back">
{visual(project)}
<span class="tile-meta"><span class="tile-number">{number}</span>{escape(" · ".join(m for m in meta if m))}</span>
<span class="tile-title">{title}</span>
{f'<span class="tile-hook">{escape(project["hook"])}</span>' if project.get("hook") else ""}
<span class="tile-tools"><span class="visually-hidden">Tools: </span>{escape(" · ".join(label(skill) for skill in project["skills"]))}</span>
<span class="tile-foot">{badge}<span class="tile-hint">Details <span aria-hidden="true">↻</span></span></span>
</button>
<div class="tile-face tile-back" id="{pid}-back" role="group" aria-label="{title}">
<p class="tile-meta"><span class="tile-number">{number}</span>{escape(CATEGORIES.get(category, ""))}{f" · {escape(role)}" if role else ""}</p>
<h3>{title}</h3>
<p class="tile-summary">{escape(project["summary"])}</p>
{f'<p class="tile-result"><strong>Result</strong> {escape(result)}</p>' if result else ""}
{gallery(project) if project.get("images") else ""}
{f'<p class="tile-plain"><strong>In plain words</strong> {escape(project["summary_simple"])}</p>' if project.get("summary_simple") else ""}
<div class="tile-actions">{"".join(links)}<button type="button" class="tile-close">Flip back <span aria-hidden="true">↺</span></button></div>
</div>
</div>
</li>'''


tiles = "".join(tile(index, project) for index, project in enumerate(ordered, 1))
wall = "".join(
    f'<a href="#{attr(p["id"])}" data-category="{attr(p.get("category", ""))}" data-jump="{attr(p["id"])}" title="{attr(p["title"])}">'
    f'<span class="visually-hidden">{escape(p["title"])}</span><span aria-hidden="true">{i:02d}</span></a>'
    for i, p in enumerate(ordered, 1)
)
legend = "".join(
    f'<li data-category="{key}"><i aria-hidden="true"></i>{escape(text)}<span>{counts[key]}</span></li>'
    for key, text in CATEGORIES.items() if counts[key]
)
filters = f'<button type="button" data-filter="all" aria-pressed="true">All<span>{len(projects)}</span></button>' + "".join(
    f'<button type="button" data-filter="{key}" data-category="{key}" aria-pressed="false"><i aria-hidden="true"></i>{escape(text)}<span>{counts[key]}</span></button>'
    for key, text in CATEGORIES.items() if counts[key]
)


def usage_row(skill, used):
    squares = "".join(f'<i data-category="{attr(p.get("category", ""))}"></i>' for p in ordered if skill in p["skills"])
    return (f'<li><button type="button" data-skill="{attr(skill)}" aria-pressed="false">'
            f'<span class="usage-name">{escape(label(skill))}</span><span class="usage-squares" aria-hidden="true">{squares}</span>'
            f'<span class="usage-count">{used} project{"s" if used != 1 else ""}</span></button></li>')


usage = "".join(usage_row(skill, used) for skill, used in sorted(skill_use.items(), key=lambda item: (-item[1], label(item[0]))))
used_labels = {label(skill).lower() for skill in skill_use}
toolkit = [tool for group, tools in groups.items() if group != "Spoken" for tool in tools if tool.lower() not in used_labels]
spoken = groups.get("Spoken", [])
emails = f'mailto:{contact["email"]}' if contact.get("email") else None
buttons = "".join(
    f'<a class="button{" button-primary" if title == "Email" else ""}" href="{attr(url)}">{title} <span aria-hidden="true">↗</span></a>'
    for title, url in (("Email", emails), ("Résumé (PDF)", contact.get("resume")), ("Full CV (PDF)", contact.get("cv")),
                        ("LinkedIn", contact.get("linkedin")), ("GitHub", contact.get("github"))) if url
)
extras = "".join(
    f"<div><dt>{escape(term)}</dt><dd>{chips(items)}</dd></div>"
    for term, items in (("Also in my toolkit", toolkit), ("Languages I speak", spoken)) if items
)

page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{len(projects)} projects by {name}: data science and machine learning, AI and LLM apps, client work, teaching and apps, with the tools behind each one.">
<title>Projects · {name}</title>
<meta property="og:title" content="Projects · {name}">
<meta property="og:description" content="{len(projects)} projects: data science and machine learning, AI and LLM apps, client work, teaching and apps.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://mianiela22.github.io/mirla-s-portafolio/projects.html">
<meta property="og:image" content="https://mianiela22.github.io/mirla-s-portafolio/images/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="images/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#ffffff">
<link rel="preload" href="fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/source-serif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="css/site.css?v={version}">
<script type="module" src="js/projects.js?v={version}"></script>
</head>
<body class="projects-body" data-tab="data-science">
<a class="skip" href="#main">Skip to content</a>
<header class="header header-simple"><div class="shell header-content"><a class="wordmark" href="index.html"><span class="wordmark-mark" aria-hidden="true">MI</span><span>{name}</span></a>
<nav aria-label="Main navigation"><a href="index.html">Portfolio</a><a href="projects.html" aria-current="page">Projects</a><a href="index.html#contact">Contact</a>{f'<a href="{attr(contact["resume"])}" download>Résumé</a>' if contact.get("resume") else ""}</nav></div></header>

<main id="main" class="shell projects-page">
<section class="opening projects-opening" aria-labelledby="page-title">
<div class="opening-text">
<p class="opening-kicker">Portfolio · Projects &amp; tools</p>
<h1 id="page-title">Everything<br> I've built.</h1>
<p class="promise">From the models behind the portfolio chapters to client work, AI automation, chatbots and apps.</p>
<p class="identity">Open any tile to see what it is, what I used and where the code lives.</p>
<div class="opening-actions"><a class="button button-primary" href="#work">Browse the work <span aria-hidden="true">↓</span></a><a class="button" href="#tools">Tools I used <span aria-hidden="true">↓</span></a></div>
</div>
<figure class="opening-result project-wall-card">
<div class="result-heading"><strong>{len(projects)}</strong><span>Projects, by kind</span></div>
<nav class="project-wall" aria-label="Jump to a project" style="--cols:{next((c for c in (6, 5, 4) if len(projects) % c == 0), 6)}">{wall}</nav>
<ul class="wall-legend">{legend}</ul>
<figcaption>Each square is one project. Pick one to open it.</figcaption>
</figure>
</section>

<section class="projects-section" id="work" aria-labelledby="work-title">
<div class="projects-heading"><h2 id="work-title">The work</h2><div class="project-filters" role="group" aria-label="Filter projects by kind">{filters}</div></div>
<p class="filter-status" role="status"></p>
<ul class="tiles">{tiles}</ul>
</section>

<section class="projects-section" id="tools" aria-labelledby="tools-title">
<div class="projects-heading"><h2 id="tools-title">What I used, and where</h2><p>Each square is a project that used the tool, in the color of its kind. Pick a tool to show only those projects.</p></div>
<ul class="usage">{usage}</ul>
<dl class="toolkit">{extras}</dl>
</section>

<section class="contact" id="contact"><p class="kicker">Contact</p><h2>If any of this is useful to your team, I'd like to talk.</h2><div class="actions">{buttons}</div></section>
</main>
<dialog class="lightbox" aria-label="Screenshot viewer">
<figure><img src="" alt=""><figcaption></figcaption></figure>
<div class="lightbox-bar"><button type="button" data-step="-1" aria-label="Previous screenshot">←</button><span class="lightbox-count"></span><button type="button" data-step="1" aria-label="Next screenshot">→</button><button type="button" class="lightbox-close" aria-label="Close">Close</button></div>
</dialog>
<footer class="shell footer"><span>Each tile lists the languages and tools I used. Code links go to public repositories.</span><a href="https://github.com/mianiela22/mirla-s-portafolio">View source ↗</a></footer>
</body></html>
'''
(root / "projects.html").write_text(page, encoding="utf-8")
