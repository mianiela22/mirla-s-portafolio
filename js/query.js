import { element as el, link } from './data.js';
import { initial, presets, starter } from './presets.js';
import { basicSetup, EditorView, HighlightStyle, keymap, sql, SQLite, syntaxHighlighting, tags } from './vendor/editor.js';

function connect(dataset) {
  let worker;
  let requestId = 0;
  let ready;
  function start() {
    worker = new Worker(new URL('./sql-worker.js', import.meta.url));
    ready = request('init', dataset, 12000);
    return ready;
  }
  function request(kind, value, timeout) {
    const target = worker;
    const id = ++requestId;
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        target.removeEventListener('message', receive);
        target.removeEventListener('error', fail);
      };
      const receive = event => {
        if (event.data.id !== id) return;
        cleanup();
        if (event.data.error) reject(new Error(event.data.error));
        else resolve(event.data.value);
      };
      const fail = () => {
        cleanup();
        target.terminate();
        worker = null;
        reject(new Error('The SQL engine stopped. Try running the query again.'));
      };
      const timer = setTimeout(() => {
        cleanup();
        target.terminate();
        worker = null;
        reject(new Error('The query took too long. Try a narrower query.'));
      }, timeout);
      target.addEventListener('message', receive);
      target.addEventListener('error', fail);
      target.postMessage({ id, kind, value });
    });
  }
  return {
    schema: start(),
    async run(value) {
      await (worker ? ready : start());
      return request('query', value, 2500);
    },
  };
}

const highlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword], color: 'var(--teal)' },
  { tag: tags.string, color: 'var(--gold)' },
  { tag: [tags.number, tags.bool], color: 'var(--accent-text)' },
  { tag: tags.comment, color: 'var(--muted)', fontStyle: 'italic' },
]);

let d3Promise;
function loadD3() {
  if (!d3Promise) d3Promise = new Promise((resolve, reject) => {
    const script = el('script', { src: new URL('./vendor/d3.min.js', import.meta.url).href });
    script.onload = () => resolve(globalThis.d3);
    script.onerror = () => { d3Promise = null; reject(new Error('The chart library could not load.')); };
    document.head.append(script);
  });
  return d3Promise;
}

async function drawChart(chart, columns, rows, count) {
  const d3 = await loadD3();
  const label = columns.findIndex((_, index) => index !== count);
  const values = rows.filter(row => typeof row[count] === 'number');
  const scale = d3.scaleLinear().domain([0, d3.max(values, row => row[count]) || 1]).range([0, 100]);
  d3.select(chart).selectAll('div').data(values).join('div').attr('class', 'chart-row')
    .each(function(row, index) {
      const name = label < 0 ? 'Row ' + (index + 1) : String(row[label] ?? 'NULL');
      this.replaceChildren(el('span', {}, name), el('span', { class: 'bar-lane' },
        el('span', { class: 'bar', style: 'width:' + scale(row[count]) + '%', 'aria-hidden': 'true' })),
        el('strong', {}, String(row[count])));
    });
}

function showRows(target, result, dataset, seconds) {
  const { columns, rows, limited } = result;
  const byTitle = new Map(dataset.projects.map(project => [project.title, project]));
  const headers = el('thead', {}, el('tr', {}, columns.map(column => el('th', { scope: 'col' }, column))));
  const body = el('tbody');
  const pageSize = 8;
  let page = 0;
  const totalPages = Math.ceil(rows.length / pageSize);
  const previous = el('button', { class: 'button', type: 'button' }, 'Previous');
  const next = el('button', { class: 'button', type: 'button' }, 'Next');
  const pageLabel = el('span', { 'aria-live': 'polite', class: 'query-status' });
  const count = columns.findIndex(column => /^(n|count|count\s*\(.*\))$/i.test(column));
  const chart = el('div', { class: 'query-chart', hidden: '', 'aria-label': 'Result counts' });
  const chartToggle = el('button', { class: 'button', type: 'button', 'aria-expanded': 'false' }, 'Show as chart');
  function currentRows() {
    return rows.slice(page * pageSize, (page + 1) * pageSize);
  }
  function showPage() {
    body.replaceChildren(...currentRows().map(row => el('tr', {}, row.map((value, index) => {
      const project = typeof value === 'string' && byTitle.get(value);
      return el('td', { 'data-column': columns[index] }, project?.github ? link(value, project.github, 'result-link') : String(value ?? 'NULL'));
    }))));
    previous.disabled = page === 0;
    next.disabled = page + 1 >= totalPages;
    pageLabel.textContent = 'Page ' + (page + 1) + ' of ' + totalPages;
    if (!chart.hidden) drawChart(chart, columns, currentRows(), count).catch(error => { chart.textContent = error.message; });
  }
  previous.onclick = () => { page--; showPage(); };
  next.onclick = () => { page++; showPage(); };
  showPage();
  chartToggle.onclick = async () => {
    chart.hidden = !chart.hidden;
    chartToggle.textContent = chart.hidden ? 'Show as chart' : 'Hide chart';
    chartToggle.setAttribute('aria-expanded', !chart.hidden);
    if (!chart.hidden) {
      try { await drawChart(chart, columns, currentRows(), count); }
      catch (error) { chart.textContent = error.message; }
    }
  };
  const status = limited ? 'Showing the first 300 rows' : rows.length + (rows.length === 1 ? ' row returned' : ' rows returned');
  target.replaceChildren(
    columns.length ? el('div', { class: 'query-table' }, el('table', { 'aria-label': 'Query results' }, headers, body)) : null,
    el('p', { class: 'query-status', role: 'status' }, status + ' in ' + seconds.toFixed(3) + ' s.'),
    el('div', { class: 'query-controls' },
      totalPages > 1 ? [previous, pageLabel, next] : null, count >= 0 && rows.length ? chartToggle : null), chart);
}

function explain(error) {
  if (/no such column:\s*(?:\w+\.)?skils\b/i.test(error)) return 'There’s no column called “skils.” Did you mean “skills”?';
  if (/no such (column|table):/.test(error)) return error.replace(/^no such (column|table): (.+)$/, 'There’s no $1 called “$2.”');
  return error;
}

export async function renderQuery(container, dataset) {
  const engine = connect(dataset);
  const schema = await engine.schema;
  const editorHost = el('div', { class: 'editor-host' });
  const results = el('div', { class: 'query-results' });
  const translation = el('pre', { class: 'translation', hidden: '', tabindex: '0' });
  const note = el('p', { class: 'query-status', hidden: '' }, 'Switch to SQL to write your own.');
  const runButton = el('button', { class: 'button primary', type: 'button' }, '▶ Run');
  const reset = el('button', { class: 'reset', type: 'button' }, 'Reset');
  const shortcut = el('kbd', {}, /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ + Enter' : 'Ctrl + Enter');
  const schemaPanel = el('details', { class: 'schema' }, el('summary', {}, 'Schema'));
  schemaPanel.open = matchMedia('(min-width: 721px)').matches;
  let selected = initial;
  let currentLanguage = 'sql';
  let loading = false;

  const editor = new EditorView({
    doc: starter,
    parent: editorHost,
    extensions: [
      keymap.of([{ key: 'Mod-Enter', run: () => { execute(); return true; } }]),
      basicSetup,
      syntaxHighlighting(highlight),
      sql({ dialect: SQLite, schema }),
      EditorView.contentAttributes.of({ 'aria-label': 'SQL query', spellcheck: 'false' }),
      EditorView.lineWrapping,
    ],
  });

  for (const [table, columns] of Object.entries(schema)) {
    const columnButtons = columns.map(column => {
      const button = el('button', { type: 'button', title: 'Insert ' + column }, column);
      button.onclick = () => {
        setLanguage('sql');
        editor.dispatch(editor.state.replaceSelection(column));
        editor.focus();
      };
      return button;
    });
    schemaPanel.append(el('div', { class: 'schema-table' }, el('h3', {}, table), columnButtons));
  }

  const languages = [['sql', 'SQL'], ['pandas', 'pandas'], ['r', 'R'], ['english', 'Plain English']];
  const languageButtons = languages.map(([value, label]) => {
    const button = el('button', { type: 'button', 'aria-pressed': String(value === 'sql') }, label);
    button.onclick = () => setLanguage(value);
    return button;
  });

  function setLanguage(value) {
    currentLanguage = value;
    editorHost.hidden = value !== 'sql';
    shortcut.hidden = value !== 'sql';
    runButton.hidden = value !== 'sql';
    translation.hidden = note.hidden = value === 'sql';
    translation.textContent = selected?.[value] ?? 'Choose a preset to see its translation.';
    languageButtons.forEach((button, index) => button.setAttribute('aria-pressed', languages[index][0] === value));
    if (value === 'sql') editor.requestMeasure();
  }

  function select(preset) {
    selected = preset;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: preset.sql } });
    setLanguage(currentLanguage);
  }

  const claimPresets = [
    { label: 'Which concepts have project proof?', sql: "SELECT tab, concept, proof_label FROM steps WHERE proof_type = 'project' ORDER BY tab, chapter;" },
    { label: 'Verify model metrics', sql: 'SELECT label, value FROM metrics ORDER BY label;' },
    { label: 'Claims and evidence', sql: 'SELECT c.title, e.concept, e.project FROM claims c JOIN evidence e ON e.claim_id = c.id;' },
    { label: 'Survivor votes', sql: 'SELECT vote, COUNT(*) AS n FROM votes GROUP BY vote ORDER BY n DESC;' },
  ];
  const chips = [...claimPresets, ...presets].map(preset => {
    const button = el('button', { class: 'tag', type: 'button' }, preset.label);
    button.onclick = () => { select(preset); execute(); };
    return button;
  });

  function resetQuery() {
    select(initial);
    setLanguage('sql');
  }

  function showError(message, denied = false) {
    const retry = el('button', { class: 'reset', type: 'button' }, 'Reset');
    retry.onclick = () => { resetQuery(); results.replaceChildren(); editor.focus(); };
    results.replaceChildren(el('p', { class: denied ? 'query-error denied' : 'query-error', role: 'alert' }, message), retry);
  }

  async function execute() {
    if (loading) return;
    const source = editor.state.doc.toString();
    const normalized = source.trim().replace(/;\s*$/, '').replace(/\s+/g, ' ').toLowerCase();
    if (selected?.sql !== source) selected = null;
    if (!normalized) return showError('Enter a SQL query to run.');
    if (normalized === 'drop table projects') return showError('Permission denied. Nice try.', true);
    if (normalized === 'select count(*) from coffee') return showError('ERROR: integer overflow');
    if (normalized === "select * from mirla where origin = 'honduras'") {
      document.querySelector('#main').scrollIntoView();
      return;
    }
    if (normalized === 'select * from internships') {
      results.replaceChildren(el('p', { class: 'query-status', role: 'status' }, '0 rows returned. Want to change that?'), link('Contact', '#contact'));
      return;
    }
    if (normalized === 'select * from hobbies') {
      showRows(results, { columns: ['hobby'], rows: ['Survivor superfan', 'Bowling (#PinProtectionProgram)', 'Bible study', 'Building apps'].map(hobby => [hobby]) }, dataset, 0);
      return;
    }
    const beginning = source.replace(/^(?:\s+|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)+/, '');
    if (!/^(select|with|values|explain)\b/i.test(beginning)) return showError('Only read-only queries are allowed.');
    const start = performance.now();
    loading = true;
    runButton.disabled = true;
    chips.forEach(button => { button.disabled = true; });
    try {
      const result = await engine.run(source);
      showRows(results, result, dataset, (performance.now() - start) / 1000);
    } catch (error) {
      showError(explain(error.message));
    } finally {
      loading = false;
      runButton.disabled = false;
      chips.forEach(button => { button.disabled = false; });
    }
  }

  let externalRun = Promise.resolve();
  function runSql(sqlText) {
    externalRun = externalRun.then(async () => {
      select({ sql: sqlText });
      setLanguage('sql');
      await execute();
    });
    return externalRun;
  }

  runButton.onclick = execute;
  reset.onclick = () => { resetQuery(); results.replaceChildren(); editor.focus(); };
  container.replaceChildren(el('div', { class: 'query-shell' }, schemaPanel,
    el('div', { class: 'query-main' },
      el('div', { class: 'query-presets', 'aria-label': 'Query presets' }, chips),
      el('div', { class: 'query-editor' }, editorHost, translation, note),
      el('div', { class: 'run-bar' }, runButton, shortcut, reset),
      el('div', { class: 'switcher language-switch', role: 'group', 'aria-label': 'Query language' }, languageButtons),
      results)));
  return { runSql };
}
