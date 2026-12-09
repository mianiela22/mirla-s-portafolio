import { element as el, link } from './data.js';

const blue = '#0072b2';
const orange = '#d55e00';
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const colors = [orange, blue, '#5b6573'];
const series = ['#944cdb','#df3819','#54b400','#1c7cde','#d88200','#07a08d','#db2b8b','#775643','#8b9022','#39099d','#188748','#b05400','#4e748f','#557580','#990858','#5e6b07','#0566d7'];
const json = path => fetch(path).then(response => {
  if (!response.ok) throw new Error(path);
  return response.json();
});
let modelData;
let wordData;

const svgNode = (name, properties, content) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(properties)) node.setAttribute(key, value);
  if (content != null) node.textContent = content;
  return node;
};

const fmt = value => typeof value === 'number' ? number.format(value) : String(value ?? '—');
const percent = value => (value * 100).toFixed(1) + '%';

function table(rows) {
  if (!rows.length) return el('p', {}, 'No rows in this sample.');
  const columns = Object.keys(rows[0]);
  const bible = columns.includes('testament');
  const labels = {
    book: 'Book', chapter: 'Chapter', verse: 'Verse', text: 'Text', testament: 'Testament',
    id: 'ID', name: 'Name', tribe: 'Tribe', voter_id: 'Voter ID', vote: 'Vote', eliminated_id: 'Eliminated ID',
    'Curricular units 1st sem (approved)': 'Units approved',
  };
  const anchors = { Target: 'outcome', 'Admission grade': 'scales', text: 'verse-text', id: 'join-keys', 'Voter ID': 'join-keys', Name: 'join-keys' };
  const headers = columns.map(column => el('th', {
    scope: 'col', 'data-column': column, 'data-note-anchor': anchors[column],
  }, labels[column] ?? column));
  const value = (row, column) => {
    if (column === 'Course') return String(row[column]);
    if (column === 'testament') {
      const short = { 'Old Testament': 'OT', 'New Testament': 'NT' }[row[column]];
      return short ? el('abbr', { title: row[column] }, short) : String(row[column]);
    }
    return fmt(row[column]);
  };
  return el('div', { class: 'table-wrap' + (bible ? ' verse-table' : ''), role: 'region', 'aria-label': 'Data table' },
    el('table', {}, el('thead', {}, el('tr', {}, headers)),
      el('tbody', {}, rows.slice(0, bible ? 4 : 8).map((row, index) => el('tr', {}, columns.map(column => el('td', {
        'data-column': column,
        'data-note-anchor': index === 0 && column === 'Target' && row.Target === 'Enrolled' ? 'enrolled' : null,
      }, value(row, column))))))));
}

function stats(values, formatter = fmt, verify) {
  return el('div', { class: 'stat-grid' }, Object.entries(values).map(([label, value]) => {
    const query = verify?.(label);
    return query ? el('button', { class: 'mini-button', type: 'button', 'data-metric': query }, label + ' · ' + formatter(value, label))
      : el('span', {}, label + ' · ' + formatter(value, label));
  }));
}

function bars(items, formatter = fmt) {
  if (!items.length) return el('p', {}, 'No values to display.');
  const max = Math.max(...items.map(([, n]) => Math.abs(n)), Number.EPSILON);
  return el('ul', { class: 'bars' }, items.slice(0, 10).map(([name, value], index) => el('li', { 'data-note-anchor': index === 0 ? 'first-bar' : null },
    el('span', {}, name), el('span', { class: 'bar-track', 'aria-hidden': 'true' },
      el('span', { class: 'bar-fill' + (value < 0 ? ' is-negative' : ''), style: 'width:' + Math.abs(value / max * 100) + '%' })),
    el('span', {}, formatter(value)))));
}

function chart(title, lined, labels, xTicks, yTicks, draw, legend = [], overlappingLegend = false) {
  const width = 570;
  const height = 306;
  const x = value => 53 + value * 489;
  const y = value => 258 - value * 231;
  const svg = svgNode('svg', { viewBox: '0 0 ' + width + ' ' + height, role: 'img', 'aria-label': title });
  const grid = svgNode('g', { 'data-note-anchor': 'gridlines' });
  svg.append(grid);
  const line = (x1, y1, x2, y2, stroke, strokeWidth = 1) =>
    svgNode('line', { x1, y1, x2, y2, stroke, 'stroke-width': strokeWidth });
  for (const [index, tick] of xTicks.entries()) {
    const position = x(index / (xTicks.length - 1));
    grid.append(line(position, y(0), position, y(1), lined ? '#8c9094' : '#d9dee4', lined ? 1.5 : 1));
    if (labels) svg.append(svgNode('text', { x: position, y: 271, 'text-anchor': 'middle', fill: '#5b6573', 'font-size': 11 }, tick));
  }
  for (const [index, tick] of yTicks.entries()) {
    const position = y(index / (yTicks.length - 1));
    grid.append(line(x(0), position, x(1), position, lined ? '#8c9094' : '#d9dee4', lined ? 1.5 : 1));
    if (labels) svg.append(svgNode('text', { x: 46, y: position + 4, 'text-anchor': 'end', fill: '#5b6573', 'font-size': 11 }, tick));
  }
  const marks = svgNode('g', { 'data-note-anchor': 'plot-marks' });
  svg.append(marks);
  draw(marks, x, y);
  svg.append(svgNode('line', { x1: x(0), x2: x(1), y1: y(0), y2: y(0), stroke: '#9ca8b6', 'data-note-anchor': 'x-axis' }));
  if (labels) {
    svg.append(svgNode('text', { x: 297, y: 295, 'text-anchor': 'middle', fill: '#1b1f24', 'font-size': 13 }, labels[0]));
    svg.append(svgNode('text', { transform: 'translate(15 144) rotate(-90)', 'text-anchor': 'middle', fill: '#1b1f24', 'font-size': 13 }, labels[1]));
  }
  const key = el('div', { class: 'chart-key', 'data-note-anchor': 'legend' }, legend.map(([label, color, metric]) => {
    const swatch = el('i', { style: 'background:' + color, 'aria-hidden': 'true' });
    return metric ? el('button', { class: 'mini-button', type: 'button', 'data-metric': metric }, swatch, label)
      : el('span', {}, swatch, label);
  }));
  return el('div', { class: 'chart' + (overlappingLegend ? ' overlapping-legend' : '') }, svg, key);
}

function scatter(data, title) {
  const programs = [...new Set(data.points.map(point => point.Course))];
  const color = point => data.color === 'program' ? series[programs.indexOf(point.Course) % series.length] : data.colors[point.Target];
  const maxApproved = Math.ceil(Math.max(...data.points.map(point => point['Curricular units 1st sem (approved)'])) / 5) * 5;
  const maxGrade = Math.ceil(Math.max(...data.points.map(point => point['Admission grade'])) / 20) * 20;
  const minGrade = Math.floor(Math.min(...data.points.map(point => point['Admission grade'])) / 20) * 20;
  const xTicks = Array.from({ length: 6 }, (_, i) => fmt(minGrade + (maxGrade - minGrade) * i / 5));
  const yTicks = Array.from({ length: 6 }, (_, i) => fmt(maxApproved * i / 5));
  const key = data.color === 'program' ? programs.map((program, i) => [String(program), series[i % series.length]])
    : Object.entries(data.colors);
  return chart(title, data.clutter, data.labels, xTicks, yTicks, (svg, x, y) => {
    for (const point of data.points) {
      const circle = svgNode('circle', { 'data-point': 'student-' + point.id, cx: x((point['Admission grade'] - minGrade) / (maxGrade - minGrade)),
        cy: y(point['Curricular units 1st sem (approved)'] / maxApproved), r: data.radius, fill: color(point), opacity: data.opacity });
      svg.append(circle);
    }
  }, key, data.color === 'program');
}

function roc(data, title) {
  const ticks = [0, '.2', '.4', '.6', '.8', 1];
  return chart(title, false, ['False positive rate', 'True positive rate'], ticks, ticks, (svg, x, y) => {
    svg.append(svgNode('path', { d: 'M' + x(0) + ' ' + y(0) + 'L' + x(1) + ' ' + y(1), stroke: '#a1a9b4', 'stroke-dasharray': '5 5' }));
    data.forEach((curve, i) => svg.append(svgNode('polyline', {
      points: curve.points.map(([px, py]) => x(px) + ',' + y(py)).join(' '),
      fill: 'none', stroke: colors[i], 'stroke-width': i === 1 ? 3.5 : 1.8, opacity: i === 1 ? 1 : .8,
    })));
  }, data.map((curve, i) => [curve.label + ' · AUC ' + curve.auc.toFixed(3), colors[i], curve.label + ' auc']));
}

async function model(data) {
  modelData ??= Promise.all([json('data/model.json'), json('data/students.json')]);
  const [models, students] = await modelData;
  const output = el('div');
  const sample = el('button', { class: 'mini-button', type: 'button' }, 'Try another student');
  const selector = el('select', { 'aria-label': 'Intervention timing' }, (data.options ?? ['After semester 1']).map(name => el('option', {}, name)));
  let index = 0;
  let row = { ...students[index] };
  const result = el('div', { 'aria-live': 'polite', 'data-note-anchor': 'prediction' });
  const controls = el('div');
  const names = ['Age at enrollment', 'Scholarship holder', 'Tuition fees up to date',
    'Curricular units 1st sem (enrolled)', 'Curricular units 1st sem (approved)', 'Curricular units 1st sem (grade)'];
  const label = name => name.replace('Curricular units 1st sem', 'First-semester units');

  function values() {
    const current = models[selector.value];
    const contributions = current.fields.map((name, i) => [label(name), current.weights[i] * (row[name] - current.mean[i]) / current.scale[i]]);
    const logit = current.intercept + contributions.reduce((sum, [, value]) => sum + value, 0);
    return { contributions, logit, intercept: current.intercept };
  }

  function update() {
    const { contributions, logit, intercept } = values();
    const score = 1 / (1 + Math.exp(-logit));
    result.replaceChildren(...[stats({ 'Dropout risk': score }, percent),
      data.mode === 'score' ? null : bars(contributions.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5)),
      data.mode === 'score' ? null : el('p', { class: 'exhibit-note' }, 'Intercept ' + fmt(intercept) + ' + all feature contributions = log-odds ' + fmt(logit) + '.')].filter(Boolean));
  }

  function reset() {
    row = { ...students[index] };
    controls.replaceChildren(...(data.mode === 'score' ? [stats(Object.fromEntries(names.map(name => [label(name), row[name]])))] : []));
    if (data.mode === 'local') for (const name of names) {
      const binary = name === 'Scholarship holder' || name === 'Tuition fees up to date';
      const max = binary ? 1 : Math.ceil(Math.max(row[name] * 2, 5));
      const input = el('input', { type: 'range', min: 0, max, step: 1, value: row[name], 'aria-label': label(name) });
      const value = el('span', {}, fmt(row[name]));
      input.oninput = () => {
        row[name] = Number(input.value);
        value.textContent = fmt(row[name]);
        update();
      };
      controls.append(el('label', { class: 'model-control' }, label(name), value, input));
    }
    update();
  }
  sample.onclick = () => { index = (index + 1) % students.length; reset(); };
  selector.onchange = update;
  output.append(el('div', { class: 'chart-controls' }, data.mode === 'compare' ? selector : null, sample), result, controls);
  reset();
  return output;
}

function topics(data) {
  const target = el('div');
  const selector = el('select', { 'aria-label': 'Select a book for topic modeling' }, Object.keys(data.books).map(name => el('option', {}, name)));
  const update = () => target.replaceChildren(bars(data.books[selector.value].map((score, i) => [data.labels[i], score]).sort((a, b) => b[1] - a[1]), percent));
  selector.onchange = update;
  update();
  return el('div', {}, el('div', { class: 'chart-controls' }, selector), target);
}

function seriesChart(data, title, label) {
  const min = Math.min(0, ...data.map(([, value]) => value));
  const max = Math.max(0.000001, ...data.map(([, value]) => value));
  return chart(title, false, ['Books in canonical order', label], ['', 'Genesis', '', 'Malachi / Matthew', '', 'Revelation', ''],
    Array.from({ length: 5 }, (_, i) => fmt(min + (max - min) * i / 4)), (svg, x, y) => {
      svg.append(svgNode('polyline', { fill: 'none', stroke: blue, 'stroke-width': 2,
        points: data.map(([, value], i) => x(i / (data.length - 1)) + ',' + y((value - min) / (max - min))).join(' ') }));
      data.forEach(([name, value], i) => {
        const dot = svgNode('circle', { cx: x(i / (data.length - 1)), cy: y((value - min) / (max - min)), r: 3, fill: i >= 39 ? blue : orange });
        dot.append(svgNode('title', {}, name + ': ' + fmt(value)));
        svg.append(dot);
      });
    }, [['Old Testament', orange], ['New Testament', blue]]);
}

function wordSearch() {
  const output = el('div', {}, 'Loading word frequencies…');
  const field = el('input', { type: 'search', value: 'love', 'aria-label': 'Word to find' });
  const panel = el('details', { class: 'word-search' }, el('summary', {}, 'Find a word across books'),
    el('div', { class: 'chart-controls' }, el('label', {}, 'Word ', field)), output);
  const update = async () => {
    try {
      wordData ??= json('data/word-counts.json');
      const data = await wordData;
      const word = field.value.trim().toLowerCase();
      const found = Object.hasOwn(data.words, word) && data.words[word];
      output.replaceChildren(found ? seriesChart(data.books.map(book => [book, found[book] ?? 0]), 'Frequency of ' + word, 'Word count') :
        el('p', {}, 'This word is outside the published search vocabulary.'));
    } catch {
      output.textContent = 'Word data could not load.';
    }
  };
  panel.ontoggle = () => { if (panel.open) update(); };
  field.oninput = update;
  return panel;
}

export async function renderExhibit(stage) {
  const { kind, data, title } = stage;
  switch (kind) {
    case 'table': return el('div', {},
      data.counts ? stats({ Rows: Object.values(data.counts).reduce((a, b) => a + b, 0), Outcomes: Object.keys(data.counts).length }, fmt,
        label => label === 'Rows' ? (data.counts.Enrolled ? 'Student records' : 'Known outcomes') : null) : null,
      table(data.rows), data.counts ? bars(Object.entries(data.counts)) : null,
      data.histograms ? el('details', { class: 'word-search' }, el('summary', {}, 'See standardized distributions'),
        Object.entries(data.histograms).map(([name, bins]) => el('section', {}, el('p', { class: 'exhibit-note' }, name), bars(bins)))) : null);
    case 'tables': return el('div', {}, data.map((rows, index) => el('section', {},
      el('p', { class: 'exhibit-note' }, index ? 'Vote history' : 'Castaways'), table(rows))));
    case 'scatter': return scatter(data, title);
    case 'metrics': return el('div', { class: Object.keys(data).length === 1 ? 'metric-grid metric-feature' : 'metric-grid' }, Object.entries(data).map(([label, metric]) =>
      el('button', { class: 'mini-button metric-card', type: 'button', 'data-metric': metric.label, 'data-note-anchor': label.toLowerCase() },
        el('span', {}, label),
        el('strong', {}, label === 'AUC' ? metric.value.toFixed(3) : percent(metric.value)),
        el('small', {}, metric.numerator == null ? fmt(metric.denominator) + ' test students'
          : fmt(metric.numerator) + ' of ' + fmt(metric.denominator)))));
    case 'roc': return roc(data, title);
    case 'bars': return bars(data);
    case 'model': return model(data);
    case 'shap': return el('div', { class: 'shap-chart' }, bars(data), el('p', { class: 'exhibit-note' }, 'Mean absolute SHAP value'));
    case 'text': return el('pre', { 'data-note-anchor': 'passage' }, data.split('\n').slice(0, 12).join('\n'));
    case 'topics': {
      const chooser = topics(data);
      chooser.setAttribute('data-note-anchor', 'topics');
      return chooser;
    }
    case 'series': return el('div', {}, seriesChart(data, title, 'Average sentiment'), wordSearch());
    case 'console': return link('Open SQL console', '#verify', 'button primary');
    case 'finding': return el('div', {}, el('p', { class: 'finding', 'data-note-anchor': 'result' }, data.message),
      el('p', { class: 'exhibit-note' }, fmt(data.recall.numerator) + ' of ' + fmt(data.recall.denominator) + ' students who dropped out in the held-out test set.'), el('button', {
      class: 'mini-button', type: 'button', 'data-metric': 'After semester 1 recall',
    }, 'Verify semester-one recall'));
    case 'lesson': {
      const feedback = el('p', { role: 'status', class: 'exhibit-note' });
      const options = data.options.map(([key, label]) => {
        const button = el('button', { type: 'button', class: 'mini-button' }, label);
        button.onclick = () => { feedback.textContent = data.feedback[key === data.answer ? 'right' : 'wrong']; };
        return button;
      });
      return el('div', {}, el('p', { class: 'kicker' }, 'Tribal Check · Welcome to the Island'),
        el('p', { 'data-note-anchor': 'lesson-question' }, data.question), el('div', { class: 'lesson-options' }, options), feedback,
        link('Read the source episode', data.url));
    }
    case 'workshop': return el('ul', {}, data.map(item => el('li', {}, item)));
  }
  return el('p', {}, 'This exhibit has no visual preview.');
}
