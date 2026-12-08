import { data as projects, element as el } from './data.js';
import { renderExhibit } from './exhibits.js';
import { initDisciplines, revealDiscipline } from './disciplines.js';

const load = async path => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response.json();
};
const sections = [...document.querySelectorAll('.chapter')].sort((a, b) => Number(a.dataset.chapter) - Number(b.dataset.chapter));
const rail = [...document.querySelectorAll('.rail a')];
const cached = new Map();
let disciplineExhibits;
const progress = document.querySelector('.mobile-progress span');
const steps = sections.map(section => [...section.querySelectorAll('.step-card')]);
const active = sections.map(() => -1);
const consoleHost = el('div');
const consoleDetails = el('details', { class: 'sql-section', id: 'verify' }, el('summary', {}, 'SQL console'), consoleHost);
let sqlSetup;
let pendingMetric;
let sqlModule;
let readingClaims;
let raf;

function stageAt(chapter, step) {
  const section = sections[chapter];
  const folder = section.dataset.stageFolder ?? 'stages';
  const key = folder + '/ch' + (section.dataset.localChapter ?? (chapter + 1)) + '_s' + step;
  if (!cached.has(key)) {
    cached.set(key, load('data/' + key + '.json').catch(error => {
      cached.delete(key);
      throw error;
    }));
  }
  return cached.get(key);
}

function codeBox(card, snippet) {
  const target = card.querySelector('.step-code');
  if (target.children.length || !snippet) return;
  const copy = el('button', { type: 'button', 'aria-label': 'Copy code' }, 'Copy');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      copy.textContent = 'Copied';
    } catch {
      const range = new Range();
      range.selectNodeContents(target.querySelector('pre'));
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = 'Selected';
    }
  };
  target.append(el('div', { class: 'snippet' }, el('pre', {}, el('code', {}, snippet)), copy));
}

function jump(chapter, step) {
  const target = step ? steps[chapter][step - 1] : sections[chapter];
  if (location.hash !== '#' + target.id) history.pushState(null, '', '#' + target.id);
  target.scrollIntoView();
  target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  update(chapter, step);
}

function stageControls(chapter, step) {
  const buttons = [0, ...steps[chapter].map((_, i) => i + 1)].map(index => {
    const label = index ? steps[chapter][index - 1].dataset.stageLabel : sections[chapter].dataset.stageLabel;
    const button = el('button', { type: 'button', 'aria-pressed': String(step === index) }, label);
    button.onclick = () => jump(chapter, index);
    return button;
  });
  const problems = steps[chapter].slice(step).map((card, index) => {
    const title = card.querySelector('h3').textContent;
    const button = el('button', { type: 'button', title: card.querySelector('.understanding').textContent }, title);
    button.onclick = () => jump(chapter, step + index + 1);
    return el('li', {}, button);
  });
  return [el('div', { class: 'stage-controls' }, el('div', { class: 'stage-numbers', role: 'group', 'aria-label': 'Exhibit stages' }, buttons)),
    problems.length ? el('details', { class: 'problem-list' },
      el('summary', {}, 'Show all problems'), el('ul', {}, problems)) : null];
}

async function update(chapter, step) {
  if (active[chapter] === step) return;
  active[chapter] = step;
  const section = sections[chapter];
  const figure = section.querySelector('[data-exhibit]');
  const line = section.querySelector('.chapter-understanding');
  const card = steps[chapter][step - 1];
  const intro = figure.dataset.intro;
  steps[chapter].forEach((item, index) => item.classList.toggle('active', index === step - 1));
  line.textContent = card?.querySelector('.understanding').textContent ?? intro;
  try {
    const stage = await stageAt(chapter, step);
    const visual = section.dataset.stageFolder
      ? await (disciplineExhibits ??= import('./discipline-exhibits.js')).then(module => module.renderDisciplineExhibit(stage))
      : await renderExhibit(stage);
    if (active[chapter] !== step) return;
    if (card) codeBox(card, stage.snippet);
    const previous = figure.querySelector('svg');
    const next = visual.querySelector('svg');
    if (stage.kind === 'scatter' && previous?.querySelector('[data-point]')) {
      const points = new Map([...previous.querySelectorAll('[data-point]')].map(point => [point.dataset.point, point]));
      for (const point of next.querySelectorAll('[data-point]')) {
        const existing = points.get(point.dataset.point);
        if (!existing) continue;
        for (const attribute of point.attributes) existing.setAttribute(attribute.name, attribute.value);
        point.replaceWith(existing);
      }
    }
    const legend = visual.matches('.chart') ? visual.querySelector(':scope > .chart-key') : null;
    legend?.remove();
    figure.replaceChildren(el('div', { class: 'exhibit-panel' },
      el('div', { class: 'exhibit-heading' }, el('h3', {}, stage.title)),
      el('div', { class: 'exhibit-visual' }, visual),
      legend,
      stage.note ? el('p', { class: 'exhibit-note' }, stage.note) : null,
      stageControls(chapter, step)));
  } catch {
    if (active[chapter] !== step) return;
    const retry = el('button', { class: 'mini-button', type: 'button' }, 'Retry exhibit');
    retry.onclick = () => { active[chapter] = -1; update(chapter, step); };
    figure.replaceChildren(el('div', { class: 'exhibit-panel' },
      el('p', {}, 'The data exhibit could not load. The explanation and proof links are available in the step cards.'), retry,
      stageControls(chapter, step)));
  }
}

function stepAt(chapter, lineY) {
  return steps[chapter].filter(card => card.getBoundingClientRect().top <= lineY).length;
}

function sync() {
  raf = null;
  const mobile = matchMedia('(max-width: 639px)').matches;
  const threshold = innerHeight * (mobile ? .74 : .56);
  const header = document.querySelector('.header').offsetHeight;
  let current = -1;
  sections.forEach((section, chapter) => {
    if (section.closest('[hidden]')) return;
    const rect = section.getBoundingClientRect();
    if (rect.top < threshold && rect.bottom >= threshold) current = chapter;
    if (rect.top < innerHeight * 2 && rect.bottom >= 0) {
      const linkedStep = mobile && steps[chapter].some(card => location.hash === '#' + card.id);
      const displayed = rect.top >= header + 10 && !linkedStep ? 0 : stepAt(chapter, threshold);
      update(chapter, displayed);
      const step = Math.min(steps[chapter].length, displayed + 1);
      stageAt(chapter, step).catch(() => {});
    } else if (rect.top >= innerHeight * 2 && active[chapter] > 0) {
      update(chapter, 0);
    }
  });
  rail.forEach((item, index) => index === current ? item.setAttribute('aria-current', 'true') : item.removeAttribute('aria-current'));
  const visible = rail.filter(item => !item.hidden);
  progress.style.width = (visible.indexOf(rail[current]) + 1) / visible.length * 100 + '%';
}

function schedule() {
  if (!raf) raf = requestAnimationFrame(sync);
}

async function startConsole() {
  if (!sqlSetup) {
    consoleHost.textContent = 'Loading the SQL console…';
    sqlSetup = Promise.all([projects, load('data/verification.json'), readingClaims, import('./query.js')])
      .then(async ([dataset, verification, claims, module]) => {
        const [ai, math, courses] = await Promise.all([load('data/ai/claims.json'), load('data/math/claims.json'), load('data/courses.json')]);
        sqlModule = await module.renderQuery(consoleHost, { ...dataset, verification, claims, courses, otherClaims: { AI: ai, Mathematics: math } });
        if (!pendingMetric) await sqlModule.runSql('SELECT label, value FROM metrics ORDER BY label;');
      })
      .catch(() => {
        sqlSetup = null;
        const retry = el('button', { type: 'button', class: 'button' }, 'Retry');
        retry.onclick = startConsole;
        consoleHost.replaceChildren(el('p', { role: 'alert' }, 'The SQL console could not load.'), retry);
      });
  }
  await sqlSetup;
  if (pendingMetric && sqlModule) {
    const metric = pendingMetric;
    pendingMetric = null;
    await sqlModule.runSql("SELECT label, value, numerator, denominator FROM metrics WHERE label = '" + metric.replaceAll("'", "''") + "';");
  }
}

consoleDetails.ontoggle = () => {
  sections[5].toggleAttribute('data-console-open', consoleDetails.open);
  if (consoleDetails.open) startConsole();
};
sections[5].append(consoleDetails);
document.addEventListener('click', event => {
  const metric = event.target.closest('[data-metric]');
  const consoleLink = event.target.closest('a[href="#verify"]');
  if (!metric && !consoleLink) return;
  event.preventDefault();
  revealDiscipline(consoleDetails);
  pendingMetric = metric?.dataset.metric;
  consoleDetails.open = true;
  consoleDetails.scrollIntoView();
  consoleDetails.querySelector('summary').focus({ preventScroll: true });
  startConsole();
});
sections.forEach((section, chapter) => {
  const figure = section.querySelector('[data-exhibit]');
  figure.dataset.intro = figure.querySelector('figcaption').textContent;
  const observer = new IntersectionObserver(entries => {
    entries.filter(entry => entry.isIntersecting).forEach(entry => {
      const current = Number(entry.target.dataset.step);
      stageAt(chapter, current).then(stage => codeBox(entry.target, stage.snippet)).catch(() => {});
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '80% 0px' });
  steps[chapter].forEach(card => observer.observe(card));
});

readingClaims = load('data/claims.json');
async function alignStepLink() {
  const hash = location.hash;
  const target = document.getElementById(hash.slice(1));
  if (!target?.matches('.step-card')) return;
  const chapter = Number(target.closest('.chapter').dataset.chapter) - 1;
  await update(chapter, Number(target.dataset.step));
  if (location.hash !== hash) return;
  target.scrollIntoView({ behavior: 'instant' });
  schedule();
}

initDisciplines(schedule);
window.addEventListener('hashchange', alignStepLink);
alignStepLink();
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule);
window.addEventListener('load', schedule);
schedule();
