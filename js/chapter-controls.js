import { element as el } from './data.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stepDuration = 1500;

function action(label, symbol = label) {
  return el('button', { type: 'button', class: 'button', 'aria-label': label, title: label }, symbol);
}

export function chapterControls(section, cards, render) {
  const scene = section.querySelector('.chapter-scene');
  const figure = scene.querySelector('[data-exhibit]');
  const heading = scene.querySelector('h2');
  const previous = action('Previous problem', '←');
  const next = action('Next problem', '→');
  const fix = action('Fix it');
  const reset = action('Reset to the original chart', '↺');
  const replay = action('Replay');
  const label = el('span', { class: 'chapter-step-label', tabindex: '-1' });
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-atomic': 'true' });
  const share = action('Copy step link', 'Copy link');
  const controls = el('div', { class: 'chapter-controls', role: 'group', 'aria-label': 'Chart fixes' },
    el('div', { class: 'chapter-step-picker' }, previous, label, next), fix);
  const evidence = el('div', { class: 'chapter-evidence' });
  const details = el('details', { class: 'chart-details' }, el('summary', {}, 'Fix details'),
    el('div', { class: 'chapter-actions' }, reset, replay, share), evidence);
  figure.after(controls, details, status);
  section.querySelector('.step-reference').hidden = true;
  section.classList.add('has-chapter-controls');

  let step = 0;
  let revision = 0;
  let playing = false;
  let timer;
  let touch;

  function syncControls() {
    const card = cards[step];
    label.textContent = card ? 'Problem ' + (step + 1) + ' of ' + cards.length + ' · ' + card.querySelector('h3').textContent : '✓ All fixes applied';
    label.classList.toggle('is-fixed', !card);
    previous.setAttribute('aria-disabled', String(step === 0));
    next.setAttribute('aria-disabled', String(!card));
    fix.setAttribute('aria-disabled', String(!card));
    const playback = playing ? 'Pause' : 'Replay';
    replay.textContent = playback;
    replay.setAttribute('aria-label', playback);
    replay.title = playback;
  }

  function stop() {
    playing = false;
    clearTimeout(timer);
    syncControls();
  }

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
    if (step === cards.length || failed) stop();
    syncControls();
    if (announce) status.textContent = failed ? 'The chart could not load.' : [
      applied && 'Fixed ' + applied + '.',
      label.textContent,
      cards[step]?.querySelector('.step-fix span').textContent,
    ].filter(Boolean).join(' ');
    if (playing) timer = setTimeout(() => show(step + 1), stepDuration);
  }

  function jump(destination, moveFocus = true) {
    stop();
    if (moveFocus) {
      (destination === cards.length ? label : fix).focus({ preventScroll: true });
    }
    show(destination);
  }

  function advance(direction) {
    stop();
    const destination = Math.max(0, Math.min(cards.length, step + direction));
    if (destination !== step) show(destination);
  }

  function start() {
    playing = true;
    syncControls();
    show(0);
  }

  previous.onclick = () => advance(-1);
  next.onclick = fix.onclick = () => advance(1);
  reset.onclick = () => jump(0, false);
  replay.onclick = () => playing ? stop() : start();
  share.onclick = async () => {
    stop();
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
  scene.addEventListener('click', event => {
    if (playing && !replay.contains(event.target)) stop();
  }, { capture: true });
  scene.addEventListener('focusin', event => {
    if ((evidence.contains(event.target) || figure.contains(event.target)) &&
        !event.target.closest('.annotation-marker')) stop();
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
    initialize() {
      if (!revision) show(reducedMotion.matches ? cards.length : 0, false);
    },
    pause() {
      if (playing) stop();
    },
    open(destination) {
      jump(destination, false);
      heading.tabIndex = -1;
      const hash = location.hash;
      const ticket = revision;
      requestAnimationFrame(() => {
        if (hash === location.hash && ticket === revision) heading.focus({ preventScroll: true });
      });
    },
  };
}
