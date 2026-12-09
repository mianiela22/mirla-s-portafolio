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
  // Remaining problems are shown by the callout and step list; the chart itself stays sharp.
  figure.dataset.remaining = remaining;
}
