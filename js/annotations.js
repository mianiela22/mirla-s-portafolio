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
  return visual;
}

export function annotatedPlot(section, cards, step, visual) {
  const next = cards[step];
  const chart = el('div', { class: 'exhibit-visual' }, visual);
  const plot = el('div', { class: 'plot-frame' }, chart);
  let callout;
  if (next) {
    const anchor = representative(visual, targets[section.id]?.[step]);
    const id = section.id.replaceAll('/', '-') + '-problem-' + (step + 1);
    callout = el('div', { class: 'problem-callout', id },
      el('p', { class: 'problem-label' }, 'Problem ' + (step + 1) + ' of ' + cards.length),
      el('p', { class: 'problem-title' }, next.querySelector('h3').textContent),
      el('p', { class: 'problem-text' }, next.querySelector('.step-fix').previousElementSibling.textContent.replace(/^What's wrong\?\s*/, '')));
    if (anchor !== visual) {
      anchor.setAttribute('data-note-active', '');
      anchor.setAttribute('aria-describedby', id);
    }
  } else {
    callout = el('div', { class: 'problem-callout is-done' },
      el('p', { class: 'problem-label' }, 'All ' + cards.length + ' problems fixed'),
      el('p', { class: 'problem-title' }, section.querySelector('.chapter-takeaway')?.textContent ?? ''));
  }
  const layout = el('div', { class: 'annotated-exhibit' }, callout, plot);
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
