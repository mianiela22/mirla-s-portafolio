const quiet = [135, 148, 165];
const caught = [0, 114, 178];
const missed = [213, 94, 0];

const mix = (a, b, time) => a.map((value, index) => value + (b[index] - value) * time);
const clamp = value => Math.max(0, Math.min(1, value));
const ease = time => 1 - (1 - time) ** 3;
const delayOf = (index, count, amount) => index / Math.max(1, count - 1) * amount;

function noise(count, chapter) {
  let seed = 2027 + chapter * 7919;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  return Array.from({ length: count }, () => [.06 + random() * .88, .11 + random() * .76, .009, 0, ...quiet]);
}

function drawBoundary(grid, size) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const context = tile.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const probability = grid[y * size + x];
      const color = probability >= 128 ? caught : missed;
      const [red, green, blue] = mix([255, 255, 255], color, .15);
      image.data.set([red, green, blue, 255], ((size - y - 1) * size + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return tile;
}

async function aiOpening(data) {
  const bytes = Uint8Array.from(atob(data.grid), character => character.charCodeAt(0));
  const decompressed = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const grid = new Uint8Array(await new Response(decompressed).arrayBuffer());
  return {
    points: data.points.map(([x, y, label]) => [.025 + x * .00095, .05 + (1000 - y) * .00091, .0075, 0, ...(label ? caught : missed)]),
    backdrop: drawBoundary(grid, data.size),
    caption: 'Simulated two-moons observations and their fitted k-nearest-neighbor decision regions (' + data.model + ').',
  };
}

function mathOpening(data) {
  const heights = Array(data.bins).fill(0);
  for (const bin of data.observations) heights[bin]++;
  const step = Math.min(.065, .79 / Math.max(...heights));
  const level = Array(data.bins).fill(0);
  return {
    points: data.observations.map(bin => [
      .07 + (bin + .5) * .86 / data.bins,
      .93 - (level[bin]++ + .5) * step,
      Math.min(.0095, step * .21), 0, ...caught,
    ]),
    axis: true,
    curve: data.normalCurve.map(([x, y]) => [.07 + x * .86, .93 - y * step]),
    caption: 'Sample means of ' + data.variable.toLowerCase() + '. Each dot averages ' + data.sampleSize
      + ' student records. The line is a fitted normal curve.',
  };
}

function homeOpening(grid) {
  const cells = [...grid.children];
  const columns = Number(grid.dataset.columns);
  const rows = Math.ceil(cells.length / columns);
  const step = 1 / columns;
  return {
    points: cells.map((cell, index) => [
      (index % columns + .5) * step, (Math.floor(index / columns) + .5) / rows,
      step * .40, 1, ...(cell.classList.contains('missed') ? missed : caught),
    ]),
  };
}

export function createOpeningMotion() {
  const art = document.querySelector('[data-opening-art]');
  const grid = art.querySelector('.recall-grid');
  const canvas = art.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const cache = new Map([['data-science', Promise.resolve(homeOpening(grid))]]);
  let selected;
  let scene;
  let frame;
  let destination;
  let destinationTab;
  let currentPoints;
  let layers = [];
  let ticket = 0;
  let visible = false;

  function measure() {
    const width = art.clientWidth;
    const height = art.clientHeight;
    const scale = Math.min(devicePixelRatio || 1, 2);
    const backingWidth = Math.round(width * scale);
    const backingHeight = Math.round(height * scale);
    if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
      canvas.width = backingWidth;
      canvas.height = backingHeight;
    }
    return { width: backingWidth, height: backingHeight };
  }

  function paint() {
    if (!currentPoints) return;
    const { width, height } = measure();
    if (!width || !height) return;
    context.clearRect(0, 0, width, height);
    for (const [background, alpha] of layers) {
      context.globalAlpha = alpha;
      if (background.backdrop) context.drawImage(background.backdrop, .025 * width, .04 * height, .95 * width, .92 * height);
      if (background.axis) {
        context.strokeStyle = '#aebdca';
        context.lineWidth = Math.max(1, width / 450);
        context.beginPath();
        context.moveTo(.061 * width, .94 * height);
        context.lineTo(.939 * width, .94 * height);
        context.stroke();
      }
      if (background.curve) {
        context.strokeStyle = '#718ba0';
        context.lineWidth = Math.max(1.25, width / 260);
        context.beginPath();
        background.curve.forEach(([x, y], index) => {
          if (index) context.lineTo(x * width, y * height);
          else context.moveTo(x * width, y * height);
        });
        context.stroke();
      }
    }
    context.globalAlpha = 1;
    for (const [x, y, radius, square, red, green, blue] of currentPoints) {
      const r = radius * width;
      context.fillStyle = 'rgb(' + [red, green, blue].map(Math.round).join(',') + ')';
      context.beginPath();
      context.roundRect(x * width - r, y * height - r, r * 2, r * 2, r * (1 - square * .86));
      context.fill();
      // The missed class keeps a visible mark in addition to its color.
      if (square > .68 && red > 175 && blue < 60) {
        context.save();
        context.clip();
        context.strokeStyle = '#ffffff9c';
        context.lineWidth = Math.max(.8, r * .17);
        context.beginPath();
        context.moveTo(x * width - r, y * height + r);
        context.lineTo(x * width + r, y * height - r);
        context.stroke();
        context.restore();
      }
    }
  }

  function finish() {
    if (!destination) return;
    scene = destination;
    currentPoints = scene.points;
    layers = [[scene, 1]];
    art.dataset.motion = 'settled';
    paint();
  }

  function animate(target, tab) {
    const initial = currentPoints;
    const originLayers = layers;
    const scattered = noise(target.points.length, ticket);
    const from = initial ?? scattered;
    const scatterTime = initial ? 400 : 0;
    const duration = initial ? 1550 : 1500;
    const starting = performance.now();
    art.dataset.motion = 'animating';
    if (!initial) {
      currentPoints = scattered;
      paint();
    }

    function draw(now) {
      const time = Math.min(duration, now - starting);
      if (time >= duration || motion.matches) {
        frame = undefined;
        finish();
        return;
      }
      if (time < scatterTime) {
        const amount = ease(time / scatterTime);
        currentPoints = scattered.map((dot, index) => mix(from[index] ?? dot, dot, amount));
        layers = originLayers.map(([background, alpha]) => [background, alpha * (1 - amount)]);
      } else {
        const settle = (time - scatterTime) / (duration - scatterTime);
        const stagger = tab === 'mathematics' ? .66 : .21;
        currentPoints = target.points.map((dot, index) => {
          const wait = delayOf(index, target.points.length, stagger);
          const progress = clamp((settle - wait) / (1 - stagger));
          const point = mix(scattered[index], dot, ease(progress));
          if (tab === 'mathematics') {
            point[1] -= Math.sin(Math.PI * progress) * .28 * (1 - progress);
          }
          const color = mix(quiet, dot.slice(4), ease(clamp((progress - .38) / .62)));
          point.splice(4, 3, ...color);
          return point;
        });
        layers = [[target, ease(clamp((settle - .62) / .38))]];
      }
      paint();
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }

  function showDestination() {
    if (!destination || (scene === destination && !frame && art.dataset.motion !== 'animating')) return;
    art.classList.add('is-drawn');
    canvas.hidden = false;
    if (motion.matches) {
      finish();
    } else if (visible) {
      animate(destination, destinationTab);
    }
  }

  function getScene(tab) {
    if (!cache.has(tab)) {
      const ai = tab === 'ai';
      const pending = fetch('data/' + (ai ? 'ai' : 'math') + '/opening.json').then(response => {
        if (!response.ok) throw new Error('Opening data is unavailable.');
        return response.json();
      }).then(ai ? aiOpening : mathOpening);
      cache.set(tab, pending);
    }
    return cache.get(tab);
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !frame) showDestination();
  }, { threshold: .12 });
  intersection.observe(art);
  const resize = new ResizeObserver(paint);
  resize.observe(art);
  motion.addEventListener('change', () => {
    cancelAnimationFrame(frame);
    frame = undefined;
    if (destination) finish();
  });

  return tab => {
    if (selected === tab) return;
    selected = tab;
    const request = ++ticket;
    cancelAnimationFrame(frame);
    frame = undefined;
    destination = undefined;
    getScene(tab).then(target => {
      if (request !== ticket) return;
      destination = target;
      destinationTab = tab;
      const caption = document.querySelector('.opening-art-caption[data-discipline-opening="' + tab + '"]');
      if (caption && target.caption) caption.textContent = target.caption;
      showDestination();
    }).catch(() => {
      if (request !== ticket) return;
      cache.delete(tab);
      art.classList.remove('is-drawn');
      canvas.hidden = true;
      art.dataset.motion = 'unavailable';
    });
  };
}
