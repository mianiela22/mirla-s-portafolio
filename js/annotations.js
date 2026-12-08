import { element as el } from './data.js';

const svgNS = 'http://www.w3.org/2000/svg';

// Coordinates are relative to the plot. Keep each marker in the same place
// through the chapter so it can turn into a check when its fix is applied.
const targets = {
  'claim-1': [[76, 31], [42, 44]],
  'claim-2': [[83, 18], [46, 48], [52, 81], [23, 28]],
  'claim-3': [[28, 40], [44, 56], [68, 30]],
  'claim-4': [[42, 37], [66, 48], [79, 24]],
  'claim-5': [[18, 24], [42, 43], [65, 28], [77, 62]],
  'claim-6': [[31, 35], [52, 55], [75, 24]],
  'claim-7': [[40, 49], [63, 32], [75, 63]],
};
const generic = [[23, 30], [46, 48], [73, 61], [61, 20], [34, 72]];

export function annotatedPlot(section, cards, step, visual, jump) {
  const next = cards[step];
  const positions = targets[section.id] ?? generic;
  const points = cards.map((card, index) => {
    const fixed = index < step;
    const [x, y] = positions[index];
    const concept = card.querySelector('h3').textContent;
    const fix = card.querySelector('.step-fix span').textContent;
    const label = el('span', { class: 'annotation-tooltip', 'aria-hidden': 'true' }, el('strong', {}, concept), el('span', {}, fix));
    const marker = el('a', {
      href: '#' + card.id,
      class: 'annotation-marker ' + (fixed ? 'is-fixed' : 'is-open') + (index === step ? ' is-next' : ''),
      style: '--x:' + x + '%;--y:' + y + '%',
      'aria-label': (fixed ? 'Fixed: ' : 'Problem: ') + concept + '. ' + fix,
    }, el('span', { class: 'annotation-icon', 'aria-hidden': 'true' }, fixed ? '✓' : '!'), label);
    marker.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      jump(index + 1);
    };
    return marker;
  });
  let connector;
  if (next) {
    const [x, y] = positions[step];
    connector = document.createElementNS(svgNS, 'svg');
    connector.setAttribute('viewBox', '0 0 100 100');
    connector.setAttribute('preserveAspectRatio', 'none');
    connector.setAttribute('class', 'annotation-leader');
    connector.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'polyline');
    path.setAttribute('points', x + ',' + y + ' ' + x + ',92 100,92');
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    path.setAttribute('class', 'leader-wide');
    const mobile = path.cloneNode();
    mobile.setAttribute('points', x + ',' + y + ' ' + x + ',98 0,98');
    mobile.setAttribute('class', 'leader-narrow');
    connector.append(path, mobile);
  }
  const note = next ? el('div', { class: 'annotation-note' },
    el('strong', {}, next.querySelector('h3').textContent),
    el('p', {}, next.querySelector('.step-fix span').textContent),
    step === 0 ? el('span', { class: 'scroll-hint' }, 'Scroll to apply the fixes ↓') : null) : null;
  return el('div', { class: 'annotated-exhibit' },
    el('div', { class: 'plot-frame' }, el('div', { class: 'exhibit-visual' }, visual), el('span', { class: 'exhibit-grain', 'aria-hidden': 'true' }), connector, points), note);
}

export function stepEvidence(card, snippet, copyCode) {
  if (!card) return null;
  const proof = [...card.querySelectorAll('.proof, .also-in')].map(node => node.cloneNode(true));
  const code = snippet ? el('details', { class: 'fix-code' },
    el('summary', {}, el('span', {}, 'Code'), el('code', {}, snippet.split('\n')[0])),
    el('div', { class: 'snippet' }, el('pre', {}, el('code', {}, snippet)), copyCode(snippet))) : null;
  return el('div', { class: 'fix-evidence' }, el('p', { class: 'fix-done' }, '✓ ', card.querySelector('h3').textContent), proof, code);
}
