importScripts('./vendor/sql-wasm.js');

let database;
const schemas = {
  projects: 'id TEXT PRIMARY KEY, title TEXT, year INTEGER, category TEXT, featured INTEGER, hook TEXT, summary TEXT, summary_simple TEXT, github TEXT, demo TEXT, image TEXT, skills TEXT, date_added TEXT',
  skills: 'project_id TEXT, skill TEXT',
  experience: 'org TEXT, role TEXT, start_year INTEGER, end_year INTEGER, place TEXT',
  metrics: 'project_id TEXT, label TEXT, value REAL, numerator INTEGER, denominator INTEGER',
  steps: 'tab TEXT, chapter INTEGER, concept TEXT, proof_type TEXT, proof_label TEXT',
  claims: 'id INTEGER PRIMARY KEY, title TEXT, area TEXT',
  evidence: 'claim_id INTEGER, step INTEGER, concept TEXT, project TEXT',
  castaways: 'id TEXT, name TEXT, tribe TEXT',
  votes: 'voter_id TEXT, vote TEXT, eliminated_id TEXT',
};

async function init(dataset) {
  const SQL = await initSqlJs({ locateFile: name => './vendor/' + name });
  database = new SQL.Database();
  for (const [name, columns] of Object.entries(schemas)) database.run('CREATE TABLE ' + name + ' (' + columns + ')');
  const projectFields = schemas.projects.split(', ').map(field => field.split(' ')[0]);
  for (const project of dataset.projects) {
    database.run('INSERT INTO projects VALUES (' + projectFields.map(() => '?').join(',') + ')',
      projectFields.map(field => field === 'skills' ? project.skills.join(', ') : project[field] ?? null));
    for (const skill of project.skills) database.run('INSERT INTO skills VALUES (?,?)', [project.id, skill]);
  }
  for (const item of dataset.experience) {
    database.run('INSERT INTO experience VALUES (?,?,?,?,?)',
      [item.org, item.role, item.start_year, item.end_year, item.place].map(value => value ?? null));
  }
  for (const { label, value, numerator, denominator } of dataset.verification.metrics) {
    database.run('INSERT INTO metrics VALUES (?,?,?,?,?)', ['dropout-prediction', label, value, numerator, denominator]);
  }
  for (const [index, claim] of dataset.claims.entries()) {
    database.run('INSERT INTO claims VALUES (?,?,?)', [index + 1, claim.title, claim.area]);
    claim.steps.forEach(([concept, , , , project], step) => {
      database.run('INSERT INTO evidence VALUES (?,?,?,?)', [index + 1, step + 1, concept, project]);
      database.run('INSERT INTO steps VALUES (?,?,?,?,?)',
        ['Why hire me', index + 1, concept, project === 'rice' ? 'experience' : 'project', project]);
    });
  }
  const names = { dropout: 'Student Dropout Prediction', bible: 'Bible NLP Analysis', course: 'Data Science Through Survivor' };
  for (const [tab, chapters] of Object.entries(dataset.otherClaims)) {
    chapters.forEach((chapter, index) => chapter.steps.forEach(step => {
      const insert = (type, label) => database.run('INSERT INTO steps VALUES (?,?,?,?,?)',
        [tab, index + 1, step.concept, type, label]);
      if (step.project) insert('project', names[step.project[0]]);
      for (const code of step.courses) insert('course', [code, ...dataset.courses[code]].filter(Boolean).join(' · '));
      if (tab !== 'AI' || index !== 1) insert('demo', 'Built for this page');
      else if (!step.courses.length) insert('pending', 'Course details pending');
    }));
  }
  for (const row of dataset.verification.tables.castaways) {
    database.run('INSERT INTO castaways VALUES (?,?,?)', [row.id, row.name, row.tribe]);
  }
  for (const row of dataset.verification.tables.votes) {
    database.run('INSERT INTO votes VALUES (?,?,?)', [row.voter_id, row.vote, row.eliminated_id]);
  }
  database.run('PRAGMA query_only = ON');
  return Object.fromEntries(Object.entries(schemas).map(([table, columns]) => [
    table, columns.split(', ').map(field => field.split(' ')[0]),
  ]));
}

function run(sql) {
  // Match SQLite literals, quoted identifiers, and comments before looking for semicolons.
  const tokens = /'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|;|\S/g;
  let ended = false;
  for (const [token] of sql.matchAll(tokens)) {
    if (token.startsWith('--') || token.startsWith('/*')) continue;
    if (ended) throw new Error('Run one SQL statement at a time.');
    ended = token === ';';
  }
  const statement = database.prepare(sql);
  try {
    const columns = statement.getColumnNames();
    const rows = [];
    while (rows.length <= 300 && statement.step()) rows.push(statement.get());
    const limited = rows.length > 300;
    if (limited) rows.pop();
    return { columns, rows, limited };
  } finally {
    statement.free();
  }
}

self.onmessage = async ({ data: message }) => {
  try {
    const value = message.kind === 'init' ? await init(message.value) : run(message.value);
    self.postMessage({ id: message.id, value });
  } catch (error) {
    self.postMessage({ id: message.id, error: error.message });
  }
};
