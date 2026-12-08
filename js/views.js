import { data, element as el, link, sortByNewest } from './data.js';
import { renderBrowse } from './browse.js';
import { syncProject } from './modal.js';

const buttons = [...document.querySelectorAll('[data-view]')];
const browse = document.querySelector('#browse');
const query = document.querySelector('#query');
const theme = document.querySelector('#theme');
let querySetup;

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
}

function applyTheme(value) {
  const light = value === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const label = light ? 'Switch to dark mode' : 'Switch to light mode';
  theme.textContent = light ? '☾' : '☼';
  theme.setAttribute('aria-label', label);
  theme.title = label;
}

applyTheme(read('portfolio-theme'));
theme.onclick = () => {
  const value = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(value);
  write('portfolio-theme', value);
};

function setView(view, remember = false) {
  if (view !== 'query') view = 'browse';
  browse.hidden = view !== 'browse';
  query.hidden = view !== 'query';
  buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.view === view));
  if (remember) {
    const url = new URL(location.href);
    url.searchParams.set('view', view);
    history.replaceState(history.state, '', url);
    write('portfolio-view', view);
  }
  if (view === 'query' && !querySetup) {
    query.textContent = 'Loading the SQL console…';
    querySetup = Promise.all([data, import('./query.js')])
      .then(([dataset, module]) => module.renderQuery(query, dataset))
      .catch(() => {
        const retry = el('button', { class: 'button', type: 'button' }, 'Retry');
        retry.onclick = () => { querySetup = null; setView('query'); };
        query.replaceChildren(el('p', { role: 'alert' }, 'The SQL console could not load.'), retry);
      });
  }
}

function renderProfile(dataset) {
  const { profile, projects } = dataset;
  const latest = [...projects].filter(project => project.date_added).sort(sortByNewest)[0];
  if (latest) {
    const date = new Date(latest.date_added + 'T00:00:00Z');
    document.querySelector('#updated').textContent = '· Data last updated ' +
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
  }
  const groups = Object.entries(profile.skill_groups).map(([label, skills]) =>
    el('div', { class: 'skill-group' }, el('strong', {}, label),
      skills.map(skill => el('span', { class: 'tag' }, skill))));
  document.querySelector('#skill-groups').append(...groups);
  const contact = document.querySelector('#contact-actions');
  if (profile.email) {
    const email = el('button', { class: 'button primary', type: 'button' }, 'Email');
    const status = el('span', { role: 'status', class: 'view-caption' });
    email.onclick = async () => {
      try {
        await navigator.clipboard.writeText(profile.email);
        status.textContent = 'Copied!';
      } catch {
        status.textContent = profile.email;
      }
    };
    contact.append(email, status);
  }
  if (profile.linkedin) contact.append(link('LinkedIn ↗', profile.linkedin));
  if (profile.github) contact.append(link('GitHub ↗', profile.github));
  if (profile.resume) document.querySelector('#resume').append(link('Download resume (PDF)', profile.resume, 'button', { download: '' }));
}

buttons.forEach(button => button.onclick = () => setView(button.dataset.view, true));
const currentView = () => new URLSearchParams(location.search).get('view') || read('portfolio-view');
setView(currentView());
window.addEventListener('popstate', () => setView(currentView()));
data.then(dataset => {
  renderBrowse(browse, dataset.projects);
  document.querySelector('#dataset-count').textContent = dataset.projects.length + ' projects';
  renderProfile(dataset);
  const sync = () => syncProject(dataset.projects);
  window.addEventListener('hashchange', sync);
  sync();
}).catch(() => {
  const error = document.querySelector('#load-error');
  error.hidden = false;
  error.textContent = 'The project data could not load. Refresh to try again.';
});
