export const starter = 'SELECT title, year, skills\nFROM projects\nWHERE featured = 1\nORDER BY year DESC;';

export const presets = [
  {
    label: 'Featured projects',
    sql: 'SELECT * FROM projects WHERE featured = 1;',
    pandas: 'projects.loc[projects.featured == 1]',
    r: 'projects |> filter(featured == 1)',
    english: 'Show every column for the featured projects.',
  },
  {
    label: 'Machine learning',
    sql: "SELECT p.title FROM projects p JOIN skills s ON s.project_id = p.id WHERE s.skill = 'machine learning';",
    pandas: 'projects.merge(skills, left_on="id", right_on="project_id").query(\'skill == "machine learning"\')[["title"]]',
    r: 'projects |> inner_join(skills, by = c("id" = "project_id")) |> filter(skill == "machine learning") |> select(title)',
    english: 'Join the projects and skills tables and show projects that use machine learning.',
  },
  {
    label: 'Data science projects',
    sql: "SELECT title, year FROM projects WHERE category = 'data-science';",
    pandas: 'projects[projects.category == "data-science"][["title", "year"]]',
    r: 'projects |> filter(category == "data-science") |> select(title, year)',
    english: 'Show me the title and year of every data science project.',
  },
  {
    label: 'Skills I use most',
    sql: 'SELECT skill, COUNT(*) AS n FROM skills GROUP BY skill ORDER BY n DESC;',
    pandas: 'skills.groupby("skill").size().reset_index(name="n").sort_values("n", ascending=False)',
    r: 'skills |> count(skill, sort = TRUE)',
    english: 'Count how many projects use each skill and put the most common skills first.',
  },
  {
    label: 'Best results',
    sql: 'SELECT p.title, m.label, m.value FROM metrics m JOIN projects p ON p.id = m.project_id;',
    pandas: 'metrics.merge(projects, left_on="project_id", right_on="id")[["title", "label", "value"]]',
    r: 'metrics |> inner_join(projects, by = c("project_id" = "id")) |> select(title, label, value)',
    english: 'Show each metric with its project title, label and value.',
  },
  {
    label: 'Newest first',
    sql: 'SELECT title, year FROM projects ORDER BY year DESC;',
    pandas: 'projects.sort_values("year", ascending=False)[["title", "year"]]',
    r: 'projects |> arrange(desc(year)) |> select(title, year)',
    english: 'List titles and years, with the newest known years first.',
  },
];

export const initial = {
  sql: starter,
  pandas: 'projects.loc[projects.featured == 1, ["title", "year", "skills"]].sort_values("year", ascending=False)',
  r: 'projects |> filter(featured == 1) |> arrange(desc(year)) |> select(title, year, skills)',
  english: 'Show featured project titles, years and skills, with the newest known years first.',
};
