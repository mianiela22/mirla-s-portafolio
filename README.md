# Mirla Irias · Data Science Portfolio

A static portfolio with a project browser and a SQL console powered by SQLite in WebAssembly.

## Preview locally

Run `python3 -m http.server 3000` from the repository and visit `http://localhost:3000/`. The site works as-is on GitHub Pages. It needs no build step.

## Add or update a project

Edit [data/projects.json](data/projects.json). Use a unique ID for each project, and add any thumbnail under `images/`. Include a category, an ISO date (`YYYY-MM-DD`), skill tags, and both summaries. Set `featured` to `1` for featured work. Both Browse and the SQL console load the same data. Use `rows` when a project belongs in additional Browse rows.

The `profile` object in that file also stores the email address, LinkedIn URL, and résumé path. Add those values to show the corresponding controls. Only use public assets and links on a published portfolio.
