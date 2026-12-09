import { element as el } from './data.js';

const targets = {
  'claim-1': [['enrolled', 'outcome'], ['scales']],
  'claim-2': [['legend'], ['plot-marks'], ['x-axis'], ['gridlines']],
  'claim-3': [['accuracy'], ['recall'], ['legend', 'plot-marks']],
  'claim-4': [['prediction'], ['first-bar'], ['first-bar']],
  'claim-5': [['passage'], ['verse-text'], ['first-bar'], ['topics']],
  'claim-6': [['join-keys'], ['join-keys'], ['first-bar']],
  'claim-7': [['legend'], ['result'], ['lesson-question']],
};

function representative(visual, names = []) {
  for (const name of names) {
    const element = visual.querySelector('[data-note-anchor="' + name + '"]');
    if (element) return element;
  }
  return visual.querySelector('canvas, svg, table, pre, .bars, button') ?? visual;
}

function marker(card, fixed, jump) {
  const concept = card.querySelector('h3').textContent;
  const fix = card.querySelector('.step-fix span').textContent;
  const button = el('button', {
    type: 'button',
    class: 'annotation-marker ' + (fixed ? 'is-fixed' : 'is-open'),
    'aria-label': (fixed ? 'Review fix: ' : 'Fix: ') + concept,
    title: fixed ? concept : fix,
  }, el('span', { class: 'annotation-icon', 'aria-hidden': 'true' }, fixed ? '✓' : '!'));
  button.onclick = () => jump(Number(card.dataset.step));
  return button;
}

export function annotatedPlot(section, cards, step, visual, jump) {
  const next = cards[step];
  const complete = cards.slice(0, step).map(card => marker(card, true, jump));
  const chart = el('div', { class: 'exhibit-visual' }, visual);
  const plot = el('div', { class: 'plot-frame' }, chart,
    el('span', { class: 'exhibit-grain', 'aria-hidden': 'true' }));
  const margin = el('div', { class: 'annotation-margin' });
  const layout = el('div', { class: 'annotated-exhibit' }, plot, margin);
  if (next) {
    const anchor = representative(visual, targets[section.id]?.[step]);
    const id = section.id.replaceAll('/', '-') + '-annotation-' + (step + 1);
    const note = el('div', { class: 'annotation-note', id },
      el('strong', {}, next.querySelector('h3').textContent),
      el('p', {}, next.querySelector('.step-fix span').textContent));
    const button = marker(next, false, jump);
    anchor.id ||= id + '-target';
    anchor.setAttribute('data-note-active', '');
    anchor.setAttribute('aria-describedby', id);
    button.setAttribute('aria-controls', anchor.id);
    button.onmouseenter = button.onfocus = () => anchor.setAttribute('data-note-focus', '');
    button.onmouseleave = button.onblur = () => anchor.removeAttribute('data-note-focus');
    const leader = el('div', { class: 'annotation-gutter' }, button);
    margin.append(leader, note);
    layout.alignNote = () => {
      const bounds = plot.getBoundingClientRect();
      const target = anchor.getBoundingClientRect();
      const center = Math.min(Math.max(22, target.top + target.height / 2 - bounds.top), Math.max(22, bounds.height - 22));
      margin.style.setProperty('--target-y', center + 'px');
      margin.style.setProperty('--note-y', Math.max(0, Math.min(center - 22, bounds.height - note.offsetHeight)) + 'px');
      margin.style.setProperty('--note-height', note.offsetHeight + 'px');
    };
  }
  if (complete.length) margin.append(el('div', { class: 'annotation-completed', 'aria-label': 'Completed fixes' }, complete));
  const open = el('button', { type: 'button', class: 'button full-chart' }, 'Full chart');
  const dialogBody = el('div', { class: 'book-dialog-body' },
    complete.length ? el('div', { class: 'annotation-completed book-dialog-checks', 'aria-label': 'Completed fixes' },
      cards.slice(0, step).map(card => marker(card, true, jump))) : null);
  layout.fullChartNote = text => dialogBody.append(el('p', { class: 'exhibit-note' }, text));
  const close = el('button', { type: 'submit', class: 'button', 'aria-label': 'Close full chart' }, 'Close');
  const dialog = el('dialog', { class: 'book-dialog chart-dialog', 'aria-label': 'Full chart' },
    el('form', { method: 'dialog', class: 'book-dialog-heading' }, el('h2', {}, 'Full chart'), close),
    dialogBody);
  layout.append(dialog);
  layout.fullChart = open;
  open.onclick = () => {
    chart.inert = false;
    chart.style.transform = 'none';
    dialogBody.prepend(chart);
    dialog.showModal();
  };
  dialog.addEventListener('close', () => {
    plot.prepend(chart);
    layout.fitVisual();
  });

  layout.fitVisual = () => {
    if (dialog.open || !plot.clientHeight || !chart.offsetHeight) return;
    const fit = Math.min(1, plot.clientHeight / chart.offsetHeight);
    const scale = Math.max(.76, fit);
    const gap = Math.max(0, (plot.clientHeight - chart.offsetHeight * scale) / 2);
    plot.classList.toggle('chart-preview', fit < scale);
    chart.inert = fit < scale;
    chart.style.transform = 'translateY(' + gap + 'px) scale(' + scale + ')';
    layout.alignNote?.();
  };
  return layout;
}

export function stepEvidence(card, snippet, copyCode, fixed) {
  if (!card) return null;
  const proof = [...card.querySelectorAll('.proof, .also-in')].map(node => node.cloneNode(true));
  const code = snippet ? el('details', { class: 'fix-code' },
    el('summary', {}, 'View code'),
    el('div', { class: 'snippet' }, el('pre', {}, el('code', {}, snippet)), copyCode(snippet))) : null;
  return el('div', { class: 'fix-evidence' },
    el('p', { class: fixed ? 'fix-done' : 'fix-concept' }, fixed ? '✓ ' : '', card.querySelector('h3').textContent),
    proof.length ? el('div', { class: 'fix-where' }, el('strong', {}, 'Where I did this'), proof) : null, code);
}
