import { element as el } from './data.js';


function action(label, symbol = label) {
  return el('button', { type: 'button', class: 'button', 'aria-label': label, title: label }, symbol);
}

export function chapterControls(section, cards, render) {
  const scene = section.querySelector('.chapter-scene');
  const figure = scene.querySelector('[data-exhibit]');
  const heading = scene.querySelector('h2');
  // Two controls that never move: Back on the left, one main action on the right
  const previous = action('Previous problem', ['← ', el('span', { class: 'back-text' }, 'Back')]);
  previous.classList.add('back-button');
  const fix = action('Fix this problem', 'Fix this problem →');
  fix.classList.add('button-primary', 'fix-button');
  const label = el('span', { class: 'chapter-step-label', tabindex: '-1' });
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-atomic': 'true' });
  const share = action('Copy step link', 'Copy link');
  const meter = el('span', { class: 'step-meter', 'aria-hidden': 'true' }, cards.map(() => el('i')));
  const controls = el('div', { class: 'chapter-controls', role: 'group', 'aria-label': 'Chart fixes' },
    el('div', { class: 'chapter-step-picker' }, previous, el('span', { class: 'step-counter' }, label, meter)),
    el('div', { class: 'chapter-actions' }, fix));
  const evidence = el('div', { class: 'chapter-evidence' });
  figure.after(controls, evidence, status);
  const stepButtons = [...section.querySelectorAll('.step-item')];
  for (const button of stepButtons) button.onclick = () => jump(Number(button.dataset.goto) - 1, false);
  section.querySelector('.step-reference').hidden = true;
  section.classList.add('has-chapter-controls');

  let step = 0;
  let revision = 0;
  let touch;
  let tallest = 0;

  function syncControls() {
    const card = cards[step];
    label.textContent = card ? 'Problem ' + (step + 1) + ' of ' + cards.length : 'All ' + cards.length + ' fixed';
    label.classList.toggle('is-fixed', !card);
    meter.querySelectorAll('i').forEach((dot, index) => {
      dot.className = index < step ? 'is-done' : index === step ? 'is-current' : '';
    });
    stepButtons.forEach((button, index) => {
      const state = index < step ? 'done' : index === step ? 'current' : 'todo';
      button.dataset.state = state;
      button.querySelector('.step-status').textContent = state === 'done' ? '✓' : String(index + 1);
      if (state === 'current') button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      button.setAttribute('aria-label', button.querySelector('.step-name').textContent + (state === 'done' ? ', fixed' : state === 'current' ? ', current problem' : ''));
    });
    const restart = !card;
    fix.textContent = restart ? '↺ Start over' : 'Fix this problem →';
    fix.setAttribute('aria-label', restart ? 'Start over with the original chart' : 'Fix this problem');
    fix.title = fix.getAttribute('aria-label');
    fix.classList.toggle('button-primary', !restart);
    fix.classList.toggle('is-restart', restart);
    previous.setAttribute('aria-disabled', String(step === 0));
    previous.disabled = step === 0;
  }

  // Keep the chart box from shrinking between steps, so the page below it doesn't jump
  function holdHeight() {
    const height = figure.offsetHeight;
    if (height > tallest) {
      tallest = height;
      figure.style.minHeight = height + 'px';
    }
  }
  addEventListener('resize', () => {
    tallest = 0;
    figure.style.minHeight = '';
  });

  async function show(destination, announce = true) {
    const ticket = ++revision;
    const applied = destination > step ? cards[destination - 1].querySelector('h3').textContent : '';
    step = destination;
    figure.setAttribute('aria-busy', 'true');
    const result = await render(step, () => ticket === revision, jump, () => show(step));
    if (ticket !== revision) return;
    figure.removeAttribute('aria-busy');
    const failed = !result.ok;
    evidence.replaceChildren(...(result.evidence ? [result.evidence] : []));
    syncControls();
    holdHeight();
    if (announce) status.textContent = failed ? 'The chart could not load.' : [
      applied && 'Fixed ' + applied + '.',
      label.textContent,
      cards[step]?.querySelector('.step-fix span').textContent,
    ].filter(Boolean).join(' ');
  }

  function jump(destination, moveFocus = true) {
    if (moveFocus) fix.focus({ preventScroll: true });
    show(destination);
  }

  function advance(direction) {
    const destination = Math.max(0, Math.min(cards.length, step + direction));
    if (destination !== step) show(destination);
  }

  previous.onclick = () => advance(-1);
  fix.onclick = () => step === cards.length ? jump(0, false) : advance(1);
  share.onclick = async () => {
    const url = new URL(location.href);
    url.hash = section.id + '/' + step;
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = 'Step link copied.';
    } catch {
      location.hash = url.hash;
      status.textContent = 'Step link is in the address bar.';
    }
  };

  scene.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input, select, textarea, [contenteditable]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      advance(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  figure.addEventListener('touchstart', event => {
    touch = null;
    if (event.touches.length !== 1 || event.target.closest('input, button, select, a, textarea')) return;
    touch = event.touches[0];
  }, { passive: true });
  figure.addEventListener('touchend', event => {
    if (!touch) return;
    const end = [...event.changedTouches].find(point => point.identifier === touch.identifier);
    const dx = end ? end.clientX - touch.clientX : 0;
    const dy = end ? end.clientY - touch.clientY : 0;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) advance(dx < 0 ? 1 : -1);
    touch = null;
  }, { passive: true });
  figure.addEventListener('touchcancel', () => { touch = null; });
  syncControls();

  return {
    preload() {
      if (!revision) show(0, false);
    },
    // Chapters no longer play by themselves: the visitor fixes each problem
    initialize() {},
    pause() {},
    open(destination) {
      jump(destination, false);
      heading.tabIndex = -1;
      const hash = location.hash;
      const ticket = revision;
      requestAnimationFrame(() => {
        if (hash === location.hash && ticket === revision) heading.focus({ preventScroll: true });
      });
      section.scrollIntoView({ block: 'start' });
    },
  };
}
