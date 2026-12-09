import { createBookReader } from './book-reader.js';
import { bookDetails } from './book-details.js';
import { data as projects, element as el } from './data.js';
import { renderExhibit } from './exhibits.js';
import { initDisciplines, revealDiscipline } from './disciplines.js';
import { annotatedPlot, stepEvidence } from './annotations.js';
import { chapterControls } from './chapter-controls.js';
import { keepPoints, markNoise } from './point-motion.js';

const load = async path => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response.json();
};
const sections = [...document.querySelectorAll('.chapter')];
const cached = new Map();
let disciplineExhibits;
const queryChapter = document.querySelector('#claim-6');
const consoleHost = el('div');
const consoleDetails = el('details', { class: 'sql-section', id: 'verify' }, el('summary', {}, 'SQL console'), consoleHost);
let sqlSetup;
let pendingMetric;
let sqlModule;
let readingClaims;

function stageAt(section, step) {
  const folder = section.dataset.stageFolder ?? 'stages';
  const key = folder + '/ch' + section.dataset.localChapter + '_s' + step;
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

function chapterRenderer(section, cards) {
  const figure = section.querySelector('[data-exhibit]');
  const line = section.querySelector('.chapter-understanding');
  return async (step, isCurrent, jump, retry) => {
    const left = cards.length - step;
    const card = cards[step] ?? cards[step - 1];
    const evidenceStage = left ? stageAt(section, step + 1).catch(() => null) : null;
    try {
      const stage = await stageAt(section, step);
      const visual = section.dataset.stageFolder
        ? await (disciplineExhibits ??= import('./discipline-exhibits.js')).then(module => module.renderDisciplineExhibit(stage))
        : await renderExhibit(stage);
      if (!isCurrent()) return;
      line.textContent = step ? card.querySelector('.understanding').textContent : '';
      line.hidden = !step;
      const finishPoints = keepPoints(
        figure.querySelector('.exhibit-visual svg:has(circle[data-point])'),
        visual.querySelector('svg:has(circle[data-point])'),
      );
      const plot = annotatedPlot(section, cards, step, visual, jump);
      for (const node of figure.querySelectorAll('.plot-frame, .exhibit-visual')) measurePlots.unobserve(node);
      figure.replaceChildren(
        el('figcaption', { class: 'exhibit-caption' }, el('span', { class: 'exhibit-heading' }, stage.title), plot.fullChart),
        plot);
      for (const node of plot.querySelectorAll('.plot-frame, .exhibit-visual')) measurePlots.observe(node);
      if (stage.note) {
        figure.append(el('p', { class: 'exhibit-note' }, stage.note));
        plot.fullChartNote(stage.note);
      }
      plot.fitVisual();
      finishPoints();
      markNoise(figure, plot, visual, left);
      const snippet = left ? (await evidenceStage)?.snippet : stage.snippet;
      return { ok: true, evidence: stepEvidence(card, snippet, copyCode, !left) };
    } catch {
      if (!isCurrent()) return;
      const button = el('button', { class: 'button', type: 'button' }, 'Retry exhibit');
      button.onclick = retry;
      figure.replaceChildren(el('p', {}, 'The data exhibit could not load.'), button);
      return { ok: false, evidence: stepEvidence(card, '', copyCode, false) };
    }
  };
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
  if (consoleDetails.open) startConsole();
};
if (queryChapter) queryChapter.querySelector('.book-text').append(consoleDetails);
else document.querySelector('#panel-data-science').append(consoleDetails);
document.addEventListener('click', event => {
  const metric = event.target.closest('[data-metric]');
  const consoleLink = event.target.closest('a[href="#verify"]');
  if (!metric && !consoleLink) return;
  event.preventDefault();
  revealDiscipline(consoleDetails);
  pendingMetric = metric?.dataset.metric;
  if (location.hash !== '#verify') history.pushState(null, '', '#verify');
  syncChapters();
});
const controllers = new Map();
const stepRoutes = new Map();
const measurePlots = new ResizeObserver(entries => {
  for (const { target } of entries) target.closest('.annotated-exhibit')?.fitVisual();
});
for (const section of sections) {
  const cards = [...section.querySelectorAll('.step-description')];
  const controller = chapterControls(section, cards, chapterRenderer(section, cards));
  controllers.set(section, controller);
  stepRoutes.set(section.id + '/0', { controller, step: 0 });
  for (const [index, card] of cards.entries()) {
    const route = { controller, step: index + 1 };
    stepRoutes.set(card.id, route);
    stepRoutes.set(card.firstElementChild.id, route);
  }
}

readingClaims = load('data/claims.json');

let lastHash;
function alignStepLink(force = false) {
  if (!force && location.hash === lastHash) return;
  lastHash = location.hash;
  const route = stepRoutes.get(lastHash.slice(1));
  route?.controller.open(route.step);
}

const detailsToSync = [...document.querySelectorAll('#claims, #best-work, .proof-strip, .chart-details, .sql-section, .book-extra')].map(bookDetails);
const book = createBookReader(() => syncChapters());

function syncChapters(force = false) {
  book.open(() => {
    if (location.hash === '#verify') {
      consoleDetails.open = true;
      startConsole();
    }
    for (const sync of detailsToSync) sync();
    alignStepLink(force);
    for (const [section, controller] of controllers) {
      if (book.isOpen(section)) controller.initialize();
      else controller.pause();
    }
  }, (page, innerTarget) => {
    if (innerTarget || stepRoutes.has(location.hash.slice(1))) return;
    const heading = page.querySelector('.book-text > h2, h1:not([hidden]), :scope > h2');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
}

initDisciplines(syncChapters);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const route = stepRoutes.get(link.hash.slice(1));
  if (!route) return;
  event.preventDefault();
  revealDiscipline(document.getElementById(link.hash.slice(1)));
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  syncChapters(true);
});
