// Projects page: flip tiles, filter by kind or tool, and jump from the hero squares.
// Without this script every tile shows its front and back stacked, so nothing is lost.
const grid = document.querySelector('.tiles');
const tiles = [...grid.querySelectorAll('.tile')];
const status = document.querySelector('.filter-status');
const filterButtons = [...document.querySelectorAll('[data-filter], [data-skill]')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

grid.classList.add('is-interactive');
tiles.forEach(tile => setFlipped(tile, false, false));

function setFlipped(tile, flipped, moveFocus = true) {
  const front = tile.querySelector('.tile-front');
  const back = tile.querySelector('.tile-back');
  tile.classList.toggle('is-flipped', flipped);
  // The tile is as tall as its front; while open, it grows to fit the back.
  tile.querySelector('.tile-inner').style.minHeight = flipped ? back.scrollHeight + 'px' : '';
  front.setAttribute('aria-expanded', String(flipped));
  front.inert = flipped;
  back.inert = !flipped;
  if (moveFocus) (flipped ? back.querySelector('.tile-close') : front).focus({ preventScroll: true });
}

addEventListener('resize', () => tiles.filter(tile => tile.classList.contains('is-flipped')).forEach(tile => {
  const inner = tile.querySelector('.tile-inner');
  inner.style.minHeight = '';
  inner.style.minHeight = tile.querySelector('.tile-back').scrollHeight + 'px';
}));

grid.addEventListener('click', event => {
  const tile = event.target.closest('.tile');
  if (!tile) return;
  if (event.target.closest('.tile-front')) setFlipped(tile, true);
  else if (event.target.closest('.tile-close')) setFlipped(tile, false);
});

grid.addEventListener('keydown', event => {
  const tile = event.target.closest('.tile.is-flipped');
  if (tile && event.key === 'Escape') setFlipped(tile, false);
});

// Filters: one active at a time, either a kind (category) or a tool (skill).
function applyFilter(kind, value, label) {
  let shown = 0;
  tiles.forEach(tile => {
    const match = kind === 'all'
      || (kind === 'category' && tile.dataset.category === value)
      || (kind === 'skill' && tile.dataset.skills.split('|').includes(value));
    tile.hidden = !match;
    if (match) shown += 1;
  });
  filterButtons.forEach(button => {
    const pressed = kind === 'all' ? button.dataset.filter === 'all'
      : kind === 'category' ? button.dataset.filter === value
      : button.dataset.skill === value;
    button.setAttribute('aria-pressed', String(pressed));
  });
  status.textContent = kind === 'all' ? '' : `Showing ${shown} of ${tiles.length} · ${label}`;
}

filterButtons.forEach(button => button.addEventListener('click', () => {
  const isSkill = 'skill' in button.dataset;
  const value = isSkill ? button.dataset.skill : button.dataset.filter;
  const alreadyOn = button.getAttribute('aria-pressed') === 'true';
  const name = isSkill ? button.querySelector('.usage-name').textContent
    : [...button.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim();
  if (alreadyOn || value === 'all') applyFilter('all');
  else applyFilter(isSkill ? 'skill' : 'category', value, name);
  if (isSkill) document.getElementById('work').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
}));

// Hero squares: scroll to the project and open it.
document.querySelectorAll('[data-jump]').forEach(link => link.addEventListener('click', event => {
  const tile = document.getElementById(link.dataset.jump);
  if (!tile) return;
  event.preventDefault();
  if (tile.hidden) applyFilter('all');
  tile.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
  history.replaceState(null, '', '#' + tile.id);
  setFlipped(tile, true);
  tile.classList.remove('is-pulse');
  void tile.offsetWidth;
  tile.classList.add('is-pulse');
}));

// Opening the page at #project-id opens that tile.
const linked = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
if (linked?.classList.contains('tile')) setFlipped(linked, true, false);

// Screenshot viewer: thumbnails on a tile's back open here; without JS they are plain image links.
const viewer = document.querySelector('.lightbox');
if (viewer) {
  const image = viewer.querySelector('img');
  const caption = viewer.querySelector('figcaption');
  const count = viewer.querySelector('.lightbox-count');
  let shots = [];
  let index = 0;

  function show(next) {
    index = (next + shots.length) % shots.length;
    const thumb = shots[index].querySelector('img');
    image.src = shots[index].href;
    image.alt = thumb.alt;
    caption.textContent = thumb.alt;
    count.textContent = `${index + 1} / ${shots.length}`;
  }

  document.addEventListener('click', event => {
    const shot = event.target.closest('[data-shot]');
    if (!shot) return;
    event.preventDefault();
    shots = [...shot.closest('.tile-gallery').querySelectorAll('[data-shot]')];
    show(shots.indexOf(shot));
    viewer.showModal();
  });
  viewer.addEventListener('click', event => {
    const step = event.target.closest('[data-step]');
    if (step) show(index + Number(step.dataset.step));
    else if (event.target.closest('.lightbox-close') || event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  });
}
