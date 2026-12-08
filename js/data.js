export const data = fetch(new URL('../data/projects.json', import.meta.url)).then(response => {
  if (!response.ok) throw new Error('Could not load the projects.');
  return response.json();
});

const internshipSkills = ['python', 'sql', 'machine learning', 'statistics', 'visualization', 'communication'];
export const matchHelp = 'Share of this project’s listed skills that also appear in the sample internship skill list: Python, SQL, machine learning, statistics, visualization and communication.';

export function matchScore(project) {
  return project.skills.length
    ? Math.round(100 * project.skills.filter(skill => internshipSkills.includes(skill)).length / project.skills.length)
    : 0;
}

export function similarProjects(project, projects) {
  const overlap = candidate => candidate.skills.filter(skill => project.skills.includes(skill)).length;
  return projects.filter(candidate => candidate.id !== project.id)
    .sort((a, b) => overlap(b) - overlap(a) || a.title.localeCompare(b.title)).slice(0, 3);
}

export function element(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value != null) node.setAttribute(name, value);
  }
  node.append(...children.flat().filter(value => value != null));
  return node;
}

export function link(label, href, style = 'button', extra = {}) {
  return element('a', { href, class: style, ...extra }, label);
}

export function tags(skills) {
  return element('div', { class: 'tags' }, skills.map(skill => element('span', { class: 'tag' }, skill)));
}

export function projectURL(project) {
  return '#project/' + encodeURIComponent(project.id);
}

export const sortByNewest = (a, b) => (b.date_added || '').localeCompare(a.date_added || '') ||
  (b.year || 0) - (a.year || 0);
