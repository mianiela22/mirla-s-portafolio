import { element as el, link, similarProjects, tags } from './data.js';
import { projectImage, projectRow } from './browse.js';

const dialog = document.querySelector('#project-dialog');
const parts = { problem: 'Problem', data: 'Data', method: 'Method', result: 'Result', next: 'What I’d do next' };
let opener;

function closeProject() {
  const url = new URL(location.href);
  url.hash = '';
  history.replaceState(history.state, '', url);
  dialog.close();
}

dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeProject();
});
dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) closeProject();
});

export function syncProject(projects) {
  const id = location.hash.startsWith('#project/') ? location.hash.slice(9) : '';
  const project = projects.find(item => encodeURIComponent(item.id) === id);
  if (!project) {
    if (dialog.open) dialog.close();
    return;
  }
  const close = el('button', { class: 'icon-button', type: 'button', 'aria-label': 'Close case study' }, '×');
  close.onclick = closeProject;
  const technical = el('button', { type: 'button', 'aria-pressed': 'true' }, 'Technical');
  const simple = el('button', { type: 'button', 'aria-pressed': 'false' }, 'Explain it like I’m 12');
  const summary = el('p', { 'aria-live': 'polite' }, project.summary);
  for (const button of [technical, simple]) {
    button.onclick = () => {
      technical.setAttribute('aria-pressed', button === technical);
      simple.setAttribute('aria-pressed', button === simple);
      summary.textContent = button === simple ? project.summary_simple : project.summary;
    };
  }
  const metrics = project.metrics?.map(metric => el('div', { class: 'metric' },
    el('strong', {}, metric.value), el('span', {}, metric.label)));
  const caseStudy = Object.entries(parts).map(([key, title]) => project.case_study?.[key] ?
    el('section', { class: 'case-part' }, el('h3', {}, title), el('p', {}, project.case_study[key])) : null);
  const actions = [['GitHub ↗', project.github], ['Live demo ↗', project.demo], ['Read the full write-up ↗', project.writeup]]
    .filter(([, url]) => url).map(([label, url]) => link(label, url, 'button', { target: '_blank', rel: 'noopener noreferrer' }));
  const similar = similarProjects(project, projects);
  dialog.replaceChildren(
    el('div', { class: 'dialog-top' }, el('div', { class: 'switcher', role: 'group', 'aria-label': 'Summary style' }, technical, simple), close),
    el('div', { class: 'dialog-content' },
      projectImage(project, 'dialog-art', 'eager'),
      el('h2', { id: 'project-title' }, project.title),
      project.year || project.role ? el('p', {}, [project.year, project.role].filter(Boolean).join(' · ')) : null,
      tags(project.skills), metrics?.length ? el('div', { class: 'metric-grid' }, metrics) : null,
      summary, caseStudy, actions.length ? el('div', { class: 'actions' }, actions) : null,
      similar.length ? projectRow('More like this', similar) : null));
  if (!dialog.open) {
    opener = document.activeElement;
    dialog.showModal();
  }
  dialog.scrollTop = 0;
  close.focus({ preventScroll: true });
}
