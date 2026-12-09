export function createBookReader(onScrollTurn) {
  const reader = document.querySelector('#main');
  const cover = reader.querySelector('.book-cover');
  const contact = reader.querySelector('#contact');
  const pages = [...reader.querySelectorAll('.book-cover, .chapter, .closing, #contact')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let current;
  let currentTab;
  let wheelDistance = 0;
  let wheelTime = 0;
  let wheelTurned = false;
  let transition;
  let pending;
  let request = 0;

  function sequence() {
    const discipline = document.querySelector('[data-discipline-tab][aria-selected="true"]').dataset.disciplineTab;
    const panel = document.getElementById('panel-' + discipline);
    const chapters = [...panel.querySelectorAll('.chapter')];
    const evidence = discipline === 'data-science' ? reader.querySelector('#evidence') : panel.querySelector('.closing');
    return { discipline, pages: [cover, ...chapters, evidence, contact] };
  }

  function prepare(next, direction, commit) {
    const ticket = ++request;
    transition?.skipTransition();
    const supplement = current?.querySelector('dialog[open]');
    const details = supplement?.closest('details');
    if (details) details.open = false;
    supplement?.close();

    const update = () => {
      if (ticket !== request) return;
      current?.classList.remove('book-current');
      current = next;
      current.classList.add('book-current');
      commit();
    };

    const canAnimate = direction && current && !current.closest('[hidden]') && !motion.matches;
    reader.dataset.turn = direction < 0 ? 'back' : 'forward';
    if (canAnimate && document.startViewTransition) {
      const turn = document.startViewTransition(update);
      transition = turn;
      turn.ready.catch(() => {});
      turn.finished.then(() => {
        if (transition === turn) transition = null;
      }).catch(() => {});
    } else {
      update();
      if (canAnimate) current.querySelector('.book-leaf, .opening-result')?.animate(
        [{ transform: 'perspective(1100px) rotateY(22deg)', opacity: .75 }, { transform: 'none', opacity: 1 }],
        { duration: 310, easing: 'ease-out' },
      );
    }
  }

  function turn(forward) {
    if (!current || pending || current.querySelector('dialog[open]')) return;
    const { pages: order } = sequence();
    const destination = order[order.indexOf(current) + (forward ? 1 : -1)];
    if (!destination) return;
    history.replaceState(null, '', '#' + (destination.id || 'main'));
    onScrollTurn();
  }

  function canScroll(container, forward) {
    if (!container) return false;
    return forward ? container.scrollTop + container.clientHeight < container.scrollHeight - 2 : container.scrollTop > 1;
  }

  window.addEventListener('wheel', event => {
    if (event.ctrlKey || event.target.closest('dialog, input, textarea, select') ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        canScroll(event.target.closest('.book-overflow'), event.deltaY > 0)) return;
    event.preventDefault();
    const now = performance.now();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    if (now - wheelTime > 180) {
      wheelDistance = 0;
      wheelTurned = false;
    }
    wheelTime = now;
    if (wheelTurned) return;
    wheelDistance += delta;
    if (Math.abs(wheelDistance) < 32) return;
    const forward = wheelDistance > 0;
    wheelTurned = true;
    turn(forward);
  }, { passive: false });

  let touchStart;
  reader.addEventListener('touchstart', event => {
    touchStart = event.touches.length === 1 &&
      !event.target.closest('dialog, input, textarea, select') ? event.touches[0] : null;
  }, { passive: true });
  reader.addEventListener('touchend', event => {
    if (!touchStart) return;
    const end = [...event.changedTouches].find(point => point.identifier === touchStart.identifier);
    const x = end ? touchStart.clientX - end.clientX : 0;
    const y = end ? touchStart.clientY - end.clientY : 0;
    const canRead = canScroll(touchStart.target.closest('.book-overflow'), y > 0);
    touchStart = null;
    if (!canRead && Math.abs(y) > 38 && Math.abs(y) > Math.abs(x) * 1.25) turn(y > 0);
  }, { passive: true });
  reader.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('dialog, input, textarea, select, [contenteditable]')) return;
    let forward;
    if (['PageDown', 'ArrowDown'].includes(event.key)) forward = true;
    if (['PageUp', 'ArrowUp'].includes(event.key)) forward = false;
    if (event.key === ' ' && !event.target.closest('button, summary, a')) forward = !event.shiftKey;
    if (forward === undefined || canScroll(event.target.closest('.book-overflow'), forward)) return;
    event.preventDefault();
    if (!event.repeat) turn(forward);
  });

  for (const page of pages) {
    page.setAttribute('data-book-page', '');
    if (!page.matches('.chapter')) page.classList.add('book-overflow');
  }
  reader.classList.add('book-reader');
  document.documentElement.classList.add('has-book-reader');

  return {
    isOpen(page) {
      return page === current;
    },

    open(onOpen, onChange) {
      const { discipline, pages: order } = sequence();
      const id = location.hash.slice(1);
      const target = document.getElementById(id) ??
        (id.endsWith('/0') ? document.getElementById(id.slice(0, -2)) : null);
      const requested = target?.closest('[data-book-page]');
      const next = order.includes(requested) ? requested : cover;
      const index = order.indexOf(next);
      const route = discipline + location.hash;
      if (route === pending) return;
      if (next === current && discipline === currentTab && !pending) {
        onOpen();
        return;
      }

      const previous = order.indexOf(current);
      const sign = currentTab === discipline && previous >= 0 ? Math.sign(index - previous) : 0;
      pending = route;
      currentTab = discipline;
      prepare(next, sign, () => {
        pending = null;
        onOpen();
        const innerTarget = target && target !== next && next.contains(target) && !target.closest('[hidden]');
        onChange?.(next, innerTarget);
      });
    },
  };
}
