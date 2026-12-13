"""Build projects.html, the separate page for general projects and tools, from data/projects.json."""
from html import escape

from content import DATA as data, ROOT as root, read

site = read(data / "site.json")
catalog = read(data / "projects.json")
contact = site["contact"]
name = escape(site["name"])
groups = catalog["profile"]["skill_groups"]

CATEGORIES = {
    "education": "Education", "nlp": "Natural language processing", "ml": "Machine learning",
    "teaching": "Teaching", "fun": "Just for fun", "app": "App",
}
ACRONYMS = {"ai", "nlp", "sql"}
# Reuse the capitalization already chosen in the profile (JavaScript, scikit-learn, D3...).
display = {tool.lower(): tool for tools in groups.values() for tool in tools}


def label(skill):
    if skill in display:
        return display[skill]
    return skill.upper() if skill in ACRONYMS else skill[:1].upper() + skill[1:]


def chips(items):
    return '<ul class="chips">' + "".join(f"<li>{escape(item)}</li>" for item in items) + "</ul>"


def link(url, text):
    return f'<a href="{escape(url, quote=True)}">{text} <span aria-hidden="true">↗</span></a>'


def card(project):
    meta = [CATEGORIES.get(project.get("category"), "")]
    meta += [str(project["year"])] if project.get("year") else []
    meta += [project["role"]] if project.get("role") else []
    links = []
    if project.get("github"):
        links.append(link(project["github"], "Code"))
    if project.get("writeup") and project["writeup"].split("#")[0] != (project.get("github") or ""):
        links.append(link(project["writeup"], "Write-up"))
    elif project.get("writeup"):
        links.append(link(project["writeup"], "Read more"))
    result = (project.get("case_study") or {}).get("result")
    return (
        f'<li class="project-card" id="{escape(project["id"], quote=True)}">'
        f'<p class="project-meta">{escape(" · ".join(part for part in meta if part))}</p>'
        f'<h3>{escape(project["title"])}</h3>'
        f'<p class="project-summary">{escape(project["summary"])}</p>'
        + (f'<p class="project-result"><strong>Result</strong> {escape(result)}</p>' if result else "")
        + chips(label(skill) for skill in project["skills"])
        + (f'<p class="project-links">{" ".join(links)}</p>' if links else "")
        + "</li>"
    )


projects = catalog["projects"]
featured = sorted((p for p in projects if p.get("featured")), key=lambda p: -(p.get("year") or 0))
others = [p for p in projects if not p.get("featured")]
emails = f'mailto:{contact["email"]}' if contact.get("email") else None
buttons = "".join(
    f'<a class="button{" button-primary" if title == "Email" else ""}" href="{escape(url, quote=True)}">{title} <span aria-hidden="true">↗</span></a>'
    for title, url in (("Email", emails), ("LinkedIn", contact.get("linkedin")), ("GitHub", contact.get("github"))) if url
)
tools = "".join(
    f'<div class="tool-group"><h3>{escape(group)}</h3>{chips(items)}</div>' for group, items in groups.items()
)

page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Projects and tools from {name}: data science, NLP, teaching and small apps.">
<title>Projects and tools · {name}</title>
<meta name="theme-color" content="#ffffff">
<link rel="preload" href="fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/source-serif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="css/site.css">
</head>
<body class="projects-body" data-tab="data-science">
<a class="skip" href="#main">Skip to content</a>
<header class="header header-simple"><div class="shell header-content"><a class="wordmark" href="index.html"><span class="wordmark-mark" aria-hidden="true">MI</span><span>{name}</span></a>
<nav aria-label="Main navigation"><a href="index.html">Portfolio</a><a href="projects.html" aria-current="page">Projects</a><a href="index.html#contact">Contact</a></nav></div></header>

<main id="main" class="shell projects-page">
<section class="projects-intro" aria-labelledby="page-title">
<p class="kicker">Projects &amp; tools</p>
<h1 id="page-title">What I've built, and what I built it with.</h1>
<p>{len(projects)} projects, from the work behind the portfolio chapters to teaching, chatbots and small apps. <a href="index.html">Back to the portfolio</a></p>
<p class="projects-jump"><a href="#featured">Featured</a><a href="#more-work">More work</a><a href="#tools">Tools</a></p>
</section>
<section class="projects-section" id="featured" aria-labelledby="featured-title"><h2 id="featured-title">Featured</h2>
<ul class="project-grid">{"".join(card(p) for p in featured)}</ul></section>
<section class="projects-section" id="more-work" aria-labelledby="more-title"><h2 id="more-title">More work</h2>
<ul class="project-grid">{"".join(card(p) for p in others)}</ul></section>
<section class="projects-section" id="tools" aria-labelledby="tools-title"><h2 id="tools-title">Tools</h2>
<div class="tool-groups">{tools}</div></section>
<section class="contact" id="contact"><p class="kicker">Contact</p><h2>If any of this is useful to your team, I'd like to talk.</h2><div class="actions">{buttons}</div></section>
</main>
<footer class="shell footer"><span>Built from <code>data/projects.json</code>.</span><a href="https://github.com/mianiela22/mirla-s-portafolio">View source ↗</a></footer>
</body></html>
'''
(root / "projects.html").write_text(page, encoding="utf-8")
