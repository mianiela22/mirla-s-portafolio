const motion = matchMedia('(prefers-reduced-motion: reduce)');
const keyed = 'circle[data-point]';
const position = (point, axis) => Number(point.getAttribute('c' + axis));

export function keepPoints(previous, next) {
  if (!previous || !next || !previous.isConnected) return () => {};
  const matrix = previous.getScreenCTM();
  const oldPoints = new Map([...previous.querySelectorAll(keyed)].map(point => [point.dataset.point, point]));
  const shared = [];
  for (const target of next.querySelectorAll(keyed)) {
    const point = oldPoints.get(target.dataset.point);
    if (!point) continue;
    const animated = !motion.matches && matrix;
    const old = animated ? {
      x: position(point, 'x'), y: position(point, 'y'),
      fill: point.getAttribute('fill'), radius: point.getAttribute('r'), opacity: point.getAttribute('opacity') ?? '1',
    } : null;
    for (const running of point.getAnimations()) running.cancel();
    for (const attribute of target.attributes) point.setAttribute(attribute.name, attribute.value);
    target.replaceWith(point);
    if (old) shared.push({ point, old });
  }

  return () => {
    if (!shared.length) return;
    const after = next.getScreenCTM();
    if (!after) return;
    const inverse = after.inverse();
    for (const { point, old } of shared) {
      const start = new DOMPoint(old.x, old.y).matrixTransform(matrix).matrixTransform(inverse);
      const dx = start.x - position(point, 'x');
      const dy = start.y - position(point, 'y');
      const fill = point.getAttribute('fill');
      const radius = point.getAttribute('r');
      const opacity = point.getAttribute('opacity') ?? '1';
      const changed = Math.abs(dx) > .1 || Math.abs(dy) > .1 || old.fill !== fill || old.radius !== radius || old.opacity !== opacity;
      if (!changed) continue;
      point.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px)', fill: old.fill, r: old.radius + 'px', opacity: old.opacity },
        { transform: 'translate(0px,0px)', fill, r: radius + 'px', opacity },
      ], { duration: 540, easing: 'cubic-bezier(.22,.65,.25,1)' });
    }
  };
}

export function markNoise(figure, plot, visual, remaining) {
  const before = Number(figure.dataset.remaining ?? remaining);
  figure.dataset.remaining = remaining;
  const strength = count => Math.min(.85, count * .24);
  const grain = plot.querySelector('.exhibit-grain');
  const marks = visual.querySelectorAll('svg, canvas, .shap-chart');
  const opacity = count => String(strength(count) * .205);
  const blur = count => 'blur(' + strength(count).toFixed(2) + 'px)';
  grain.style.opacity = opacity(remaining);
  plot.style.setProperty('--exhibit-blur', remaining ? blur(remaining) : 'none');
  if (motion.matches || before === remaining) return;
  const timing = { duration: 500, easing: 'ease-out' };
  grain.animate([{ opacity: opacity(before) }, { opacity: opacity(remaining) }], timing);
  for (const mark of marks) {
    mark.animate([{ filter: blur(before) }, { filter: blur(remaining) }], timing);
  }
}
