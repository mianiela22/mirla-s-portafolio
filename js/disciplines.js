const list = document.querySelector('.discipline-tabs');
const tabs = [...list.querySelectorAll('[data-discipline-tab]')];
const panels = [...document.querySelectorAll('[data-discipline-panel]')];
const indexedClaims = [...document.querySelectorAll('[data-discipline]')];
const start = document.querySelector('.start');
const fallback = 'data-science';
let selected;

function show(discipline) {
  selected = panels.some(panel => panel.dataset.disciplinePanel === discipline) ? discipline : fallback;
  for (const tab of tabs) {
    const active = tab.dataset.disciplineTab === selected;
    tab.tabIndex = active ? 0 : -1;
    tab.setAttribute('aria-selected', String(active));
  }
  for (const panel of panels) panel.hidden = panel.dataset.disciplinePanel !== selected;
  for (const item of indexedClaims) item.hidden = item.dataset.discipline !== selected;
  start.href = document.querySelector('#claims li:not([hidden]) a').hash;
}

function targetAt(hash) {
  return hash ? document.getElementById(hash.slice(1)) : null;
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
    if (tab.dataset.disciplineTab === selected) return;
    const url = new URL(location.href);
    url.searchParams.set('discipline', tab.dataset.disciplineTab);
    url.hash = '';
    history.pushState(null, '', url);
    show(tab.dataset.disciplineTab);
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

  function restore(scrollToTarget) {
    const target = targetAt(location.hash);
    const previous = selected;
    if (!revealDiscipline(target) && !target?.closest('[data-discipline-panel]')) {
      show(new URLSearchParams(location.search).get('discipline'));
    }
    if (scrollToTarget && target && selected !== previous) target.scrollIntoView();
    onChange();
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (revealDiscipline(targetAt(link.hash))) onChange();
  });
  window.addEventListener('popstate', () => restore(true));
  window.addEventListener('hashchange', () => restore(true));
  restore(true);
  list.hidden = false;
}
