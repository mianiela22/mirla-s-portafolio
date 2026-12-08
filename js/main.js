import { data as projects, element as el } from './data.js';
import { renderExhibit } from './exhibits.js';
import { initDisciplines, revealDiscipline } from './disciplines.js';
import { annotatedPlot, stepEvidence } from './annotations.js';
import { keepPoints, markNoise } from './point-motion.js';

const load = async path => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response.json();
};
const sections = [...document.querySelectorAll('.chapter')];
const cached = new Map();
let disciplineExhibits;
const steps = sections.map(section => [...section.querySelectorAll('.step-card')]);
const active = sections.map(() => -1);
const queryChapter = document.querySelector('#claim-6');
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

function copyCode(snippet) {
  const copy = el('button', { type: 'button', 'aria-label': 'Copy code' }, 'Copy');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      copy.textContent = 'Copied';
    } catch {
      const range = new Range();
      range.selectNodeContents(copy.previousElementSibling);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = 'Selected';
    }
  };
  return copy;
}

function jump(chapter, step) {
  const target = step ? steps[chapter][step - 1] : sections[chapter];
  if (location.hash !== '#' + target.id) history.pushState(null, '', '#' + target.id);
  update(chapter, step).then(() => {
    if (location.hash !== '#' + target.id) return;
    target.scrollIntoView({ behavior: 'instant' });
    focusTitle(chapter);
  });
}

function focusTitle(chapter) {
  const title = sections[chapter].querySelector('.pin h2');
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}

async function update(chapter, step) {
  if (active[chapter] === step) return;
  active[chapter] = step;
  const section = sections[chapter];
  const figure = section.querySelector('[data-exhibit]');
  const line = section.querySelector('.chapter-understanding');
  const card = steps[chapter][step - 1];
  const intro = figure.dataset.intro;
  const left = steps[chapter].length - step;
  section.querySelector('.problem-count').textContent = left ? left + (left === 1 ? ' problem left' : ' problems left') : '✓ Fixed';
  section.querySelector('.problem-count').classList.toggle('is-fixed', !left);
  line.textContent = card?.querySelector('.understanding').textContent ?? intro;
  try {
    const stage = await stageAt(chapter, step);
    const visual = section.dataset.stageFolder
      ? await (disciplineExhibits ??= import('./discipline-exhibits.js')).then(module => module.renderDisciplineExhibit(stage))
      : await renderExhibit(stage);
    if (active[chapter] !== step) return;
    const finishPoints = keepPoints(
      figure.querySelector('.exhibit-visual svg:has(circle[data-point])'),
      visual.querySelector('svg:has(circle[data-point])'),
    );
    const legend = visual.matches('.chart') ? visual.querySelector(':scope > .chart-key') : null;
    legend?.remove();
    const plot = annotatedPlot(section, steps[chapter], step, visual, nextStep => jump(chapter, nextStep));
    figure.replaceChildren(el('div', { class: 'exhibit-panel' },
      el('div', { class: 'exhibit-heading' }, el('h3', {}, stage.title)),
      plot,
      legend,
      stage.note ? el('p', { class: 'exhibit-note' }, stage.note) : null,
      stepEvidence(card, stage.snippet, copyCode)));
    finishPoints();
    markNoise(figure, plot, visual, left);
  } catch {
    if (active[chapter] !== step) return;
    const retry = el('button', { class: 'mini-button', type: 'button' }, 'Retry exhibit');
    retry.onclick = () => { active[chapter] = -1; update(chapter, step); };
    figure.replaceChildren(el('div', { class: 'exhibit-panel' },
      el('p', {}, 'The data exhibit could not load.'), retry,
      stepEvidence(card, '', copyCode)));
  }
}

function stepAt(chapter, lineY) {
  return steps[chapter].filter(card => card.getBoundingClientRect().top <= lineY).length;
}

function sync() {
  raf = null;
  const threshold = innerHeight * .7;
  sections.forEach((section, chapter) => {
    if (section.closest('[hidden]')) return;
    const rect = section.getBoundingClientRect();
    if (rect.top < innerHeight * 2 && rect.bottom >= 0) {
      const displayed = stepAt(chapter, threshold);
      update(chapter, displayed);
      const step = Math.min(steps[chapter].length, displayed + 1);
      stageAt(chapter, step).catch(() => {});
    } else if (rect.top >= innerHeight * 2 && active[chapter] > 0) {
      update(chapter, 0);
    }
  });

}

function schedule() {
  if (!raf) raf = requestAnimationFrame(sync);
}

async function startConsole() {
  if (!sqlSetup) {
    consoleHost.textContent = 'Loading the SQL console…';
    sqlSetup = Promise.all([projects, load('data/verification.json'), readingClaims, import('./query.js')])
      .then(async ([dataset, verification, claims, module]) => {
        const [ai, math, courses, evidenceSources] = await Promise.all([
          load('data/ai/claims.json'), load('data/math/claims.json'), load('data/courses.json'), load('data/evidence-sources.json'),
        ]);
        const tabLabels = Object.fromEntries([...document.querySelectorAll('[data-discipline-tab]')]
          .map(button => [button.dataset.disciplineTab, button.textContent.trim()]));
        sqlModule = await module.renderQuery(consoleHost, {
          ...dataset, verification, claims, courses, evidenceSources, tabLabels, otherClaims: { ai, mathematics: math },
        });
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
  queryChapter?.toggleAttribute('data-console-open', consoleDetails.open);
  if (consoleDetails.open) startConsole();
};
(queryChapter ?? document.querySelector('#panel-data-science')).append(consoleDetails);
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
for (const section of sections) {
  const figure = section.querySelector('[data-exhibit]');
  figure.dataset.intro = figure.querySelector('figcaption').textContent;
  section.classList.add('has-scroll-exhibit');
}

readingClaims = load('data/claims.json');
async function alignStepLink() {
  const hash = location.hash;
  const target = document.getElementById(hash.slice(1));
  if (!target?.matches('.step-card')) return;
  const chapter = sections.indexOf(target.closest('.chapter'));
  await update(chapter, Number(target.dataset.step));
  if (location.hash !== hash) return;
  target.scrollIntoView({ behavior: 'instant' });
  focusTitle(chapter);
  schedule();
}

initDisciplines(schedule);
window.addEventListener('hashchange', alignStepLink);
alignStepLink();
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule);
window.addEventListener('load', schedule);
schedule();
