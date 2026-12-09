import { createOpeningMotion } from './opening-motion.js';
import { setClassTheme } from './class-colors.js';

const themes = { 'data-science': 'light', ai: 'dark', mathematics: 'board' };

const setOpening = createOpeningMotion();
const list = document.querySelector('.discipline-tabs');
const tabs = [...list.querySelectorAll('[data-discipline-tab]')];
const panels = [...document.querySelectorAll('[data-discipline-panel]')];
const indexedClaims = [...document.querySelectorAll('[data-discipline]')];
const openings = [...document.querySelectorAll('[data-discipline-opening]')];
const evidence = document.querySelector('[data-evidence-link]');
const contents = document.querySelector('#claims');
const selectedWork = document.querySelector('#best-work');

const routes = { ai: 'ai', mathematics: 'math' };
const legacy = { ai: 'ai', mathematics: 'mathematics', 'data-science': 'data-science' };
const fallback = 'data-science';
let selected;

function openCoverSection(hash) {
  if (hash === '#claims') contents.open = true;
  if (hash === '#best-work' && selectedWork) selectedWork.open = true;
}

function show(discipline) {
  selected = panels.some(panel => panel.dataset.disciplinePanel === discipline) ? discipline : fallback;
  for (const tab of tabs) {
    const active = tab.dataset.disciplineTab === selected;
    tab.tabIndex = active ? 0 : -1;
    tab.setAttribute('aria-selected', String(active));
  }
  for (const panel of panels) panel.hidden = panel.dataset.disciplinePanel !== selected;
  for (const item of indexedClaims) item.hidden = item.dataset.discipline !== selected;
  for (const opening of openings) opening.hidden = opening.dataset.disciplineOpening !== selected;
  document.querySelector('.opening').setAttribute('aria-labelledby', selected === fallback ? 'page-title' : 'opening-' + selected + '-title');
  document.body.dataset.tab = selected;
  document.body.dataset.theme = themes[selected];
  setClassTheme(themes[selected]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--ground').trim() || '#ffffff');
  const route = routes[selected];
  evidence.href = route ? '#' + route + '-evidence' : '#evidence';
  setOpening(selected);
}

function targetAt(hash) {
  const id = hash.slice(1);
  return document.getElementById(id) ?? (id.endsWith('/0') ? document.getElementById(id.slice(0, -2)) : null);
}

function routeDiscipline(hash) {
  if (/^#ai(?:\/|$)/.test(hash)) return 'ai';
  if (/^#math(?:\/|$)/.test(hash)) return 'mathematics';
  const target = targetAt(hash);
  return target?.closest('[data-discipline-panel]')?.dataset.disciplinePanel ??
    target?.closest('[data-discipline-opening]')?.dataset.disciplineOpening;
}

export function revealDiscipline(target) {
  const discipline = target?.closest('[data-discipline-panel]')?.dataset.disciplinePanel;
  if (!discipline || discipline === selected) return false;
  show(discipline);
  return true;
}

export function initDisciplines(onChange) {
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'Portfolio disciplines');
  for (const panel of panels) {
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'tab-' + panel.dataset.disciplinePanel);
  }

  function select(tab) {
    const discipline = tab.dataset.disciplineTab;
    if (discipline === selected) return;
    const url = new URL(location.href);
    url.searchParams.delete('discipline');
    url.hash = routes[discipline] ?? '';
    history.pushState(null, '', url);
    show(discipline);
    onChange();
  }

  for (const tab of tabs) {
    tab.setAttribute('role', 'tab');
    tab.addEventListener('click', () => select(tab));
  }
  list.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const destination = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (destination == null) return;
    event.preventDefault();
    tabs[destination].focus();
    select(tabs[destination]);
  });

  function restore() {
    openCoverSection(location.hash);
    const requested = routeDiscipline(location.hash) ?? legacy[new URLSearchParams(location.search).get('discipline')];
    if (requested || !location.hash || !selected) show(requested);
    onChange();
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    openCoverSection(link.hash);
    const discipline = routeDiscipline(link.hash);
    if (!discipline) return;
    if (targetAt(link.hash)) {
      revealDiscipline(targetAt(link.hash));
      return;
    }
    event.preventDefault();
    const tab = tabs.find(item => item.dataset.disciplineTab === discipline);
    select(tab);
    document.querySelector('.opening').scrollIntoView();
  });
  window.addEventListener('popstate', restore);
  window.addEventListener('hashchange', restore);
  document.documentElement.classList.add('has-discipline-tabs');
  list.hidden = false;
  restore();
}
