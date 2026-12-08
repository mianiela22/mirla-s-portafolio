import { element as el, link, matchHelp, matchScore, projectURL, sortByNewest, tags } from './data.js';

const rows = [
  ['featured', 'Featured work', project => project.featured === 1],
  ['hiring', 'Because you’re hiring a data scientist', project =>
    project.skills.some(skill => ['machine learning', 'statistics', 'nlp'].includes(skill))],
  ['education', 'Teaching and education', project =>
    ['education', 'teaching'].includes(project.category)],
  ['partners', 'Built with real-world partners', project => project.category === 'partner'],
  ['fun', 'Just for fun', project => project.category === 'fun'],
  ['newest', 'Newest', () => true],
];

export function projectImage(project, className, loading) {
  if (!project.image) return null;
  return el('img', { class: className, src: project.image, alt: project.hook, width: 1280, height: 720, loading });
}

function card(project) {
  const age = (Date.now() - Date.parse(project.date_added)) / 86400000;
  const badges = el('span', { class: 'badges' },
    age >= 0 && age < 60 ? el('span', { class: 'badge' }, 'NEW') : null,
    project.demo && project.demo_verified !== false ? el('span', { class: 'badge live' }, 'LIVE') : null);
  const artwork = el('span', { class: 'card-art' }, projectImage(project, '', 'lazy'),
    el('span', { class: 'card-title' }, project.title), badges);
  const preview = el('div', { class: 'card-preview' },
    el('p', {}, project.hook),
    el('span', { class: 'match', title: matchHelp }, matchScore(project) + '% match ⓘ'),
    tags(project.skills));
  return el('a', { class: 'card', href: projectURL(project), 'aria-label': 'View case study: ' + project.title }, artwork, preview);
}

export function projectRow(title, projects) {
  const track = el('div', { class: 'card-track' }, projects.map(card));
  const previous = el('button', { class: 'icon-button', type: 'button', 'aria-label': 'Scroll ' + title + ' left' }, '‹');
  const next = el('button', { class: 'icon-button', type: 'button', 'aria-label': 'Scroll ' + title + ' right' }, '›');
  previous.disabled = true;
  previous.onclick = () => track.scrollBy({ left: -504, behavior: 'auto' });
  next.onclick = () => track.scrollBy({ left: 504, behavior: 'auto' });
  const update = () => {
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  };
  track.addEventListener('scroll', update, { passive: true });
  const controls = el('div', { class: 'row-controls' }, previous, next);
  // Recheck arrow states when a track becomes interactive after being hidden.
  const section = el('section', { class: 'row' }, el('div', { class: 'row-header' }, el('h3', {}, title), controls), track);
  track.addEventListener('focusin', update);
  section.addEventListener('pointerenter', update);
  requestAnimationFrame(update);
  return section;
}

export function renderBrowse(container, projects) {
  const featured = projects.find(project => project.featured === 1);
  const banner = featured && el('section', { class: 'feature' },
    projectImage(featured, 'hero-art', 'eager'),
    el('div', { class: 'hero-copy' },
      el('p', { class: 'eyebrow' }, 'FEATURED PROJECT'),
      el('h2', {}, featured.title),
      el('p', {}, featured.hook),
      tags(featured.skills.slice(0, 3)),
      el('div', { class: 'actions' },
        link('View case study →', projectURL(featured), 'button primary'),
        featured.demo ? link('Live demo ↗', featured.demo, 'button', { target: '_blank', rel: 'noopener noreferrer' }) : null)));
  const sections = rows.map(([id, title, filter]) => {
    const matches = projects.filter(project => filter(project) || project.rows?.includes(id));
    if (id === 'newest') matches.sort(sortByNewest);
    return matches.length ? projectRow(title, matches) : null;
  });
  container.replaceChildren(...[banner, ...sections].filter(Boolean));
}
