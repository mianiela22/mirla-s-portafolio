importScripts('./vendor/sql-wasm.js');

let database;
const schemas = {
  projects: 'id TEXT PRIMARY KEY, title TEXT, year INTEGER, category TEXT, featured INTEGER, hook TEXT, summary TEXT, summary_simple TEXT, github TEXT, demo TEXT, image TEXT, skills TEXT, date_added TEXT',
  skills: 'project_id TEXT, skill TEXT',
  experience: 'org TEXT, role TEXT, start_year INTEGER, end_year INTEGER, place TEXT',
  metrics: 'project_id TEXT, label TEXT, value TEXT',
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
    for (const metric of project.metrics ?? []) database.run('INSERT INTO metrics VALUES (?,?,?)', [project.id, metric.label, metric.value]);
  }
  for (const item of dataset.experience) {
    database.run('INSERT INTO experience VALUES (?,?,?,?,?)',
      [item.org, item.role, item.start_year, item.end_year, item.place].map(value => value ?? null));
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
