import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import path from 'path';
import fs from 'fs';

let SQL: SqlJsStatic | null = null;
let db: Database | null = null;

function getDatabasePath(): string {
  const dbDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  return path.join(dbDir, 'queue_system.db');
}

async function getSql(): Promise<SqlJsStatic> {
  if (!SQL) {
    SQL = await initSqlJs({
      locateFile: (file: string) => path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', file)
    });
  }
  return SQL;
}

function saveDatabase(database: Database): void {
  try {
    const dbPath = getDatabasePath();
    const data = database.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  } catch (e) {
    console.error('Failed to save database:', e);
  }
}

function resultToObjects(results: Array<{ columns: string[]; values: unknown[][] }>): Record<string, unknown>[] {
  if (results.length === 0) return [];
  const { columns, values } = results[0];
  return values.map(row => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, idx) => {
      obj[col] = row[idx];
    });
    return obj;
  });
}

function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inString = false;
  let stringChar = '';

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const prevChar = i > 0 ? sql[i - 1] : '';

    if (!inString && (char === "'" || char === '"')) {
      inString = true;
      stringChar = char;
      current += char;
    } else if (inString && char === stringChar && prevChar !== '\\') {
      inString = false;
      current += char;
    } else if (!inString && char === ';') {
      if (current.trim()) {
        statements.push(current.trim());
      }
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    statements.push(current.trim());
  }

  return statements;
}

function executeSqlFile(database: Database, filePath: string): void {
  const sql = fs.readFileSync(filePath, 'utf8');
  const statements = splitStatements(sql);

  for (const stmt of statements) {
    if (!stmt) continue;
    try {
      database.run(stmt);
    } catch (e) {
      console.error('SQL Error:', stmt.substring(0, 80));
      console.error('Error:', e);
    }
  }
}

function initializeSchedules(database: Database): void {
  const today = new Date();
  const windows = [1, 2, 3, 4, 5];
  const dates: string[] = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    dates.push(d.toISOString().split('T')[0]);
  }

  for (const windowId of windows) {
    for (const date of dates) {
      try {
        database.run(
          `INSERT OR IGNORE INTO schedules (window_id, date, start_time, end_time, type)
           VALUES (?, ?, ?, ?, ?)`,
          [windowId, date, '09:00:00', '12:00:00', '工作']
        );
        database.run(
          `INSERT OR IGNORE INTO schedules (window_id, date, start_time, end_time, type)
           VALUES (?, ?, ?, ?, ?)`,
          [windowId, date, '13:30:00', '17:00:00', '工作']
        );
      } catch (e) {
        // ignore
      }
    }
  }
}

async function initializeDatabase(): Promise<Database> {
  const SQL = await getSql();
  const dbPath = getDatabasePath();
  const isNew = !fs.existsSync(dbPath);

  let database: Database;

  if (isNew) {
    database = new SQL.Database();
    database.run('PRAGMA foreign_keys = ON');
    executeSqlFile(database, path.join(process.cwd(), 'migrations', '001_initial_schema.sql'));
    executeSqlFile(database, path.join(process.cwd(), 'migrations', '002_seed_data.sql'));
    initializeSchedules(database);
    saveDatabase(database);
  } else {
    const buffer = fs.readFileSync(dbPath);
    database = new SQL.Database(new Uint8Array(buffer));
    database.run('PRAGMA foreign_keys = ON');
  }

  return database;
}

export async function getDb(): Promise<Database> {
  if (!db) {
    db = await initializeDatabase();
  }
  return db;
}

export function closeDb(): void {
  if (db) {
    saveDatabase(db);
    db.close();
    db = null;
  }
}

function bindAndExecute(database: Database, sql: string, params: unknown[] = []): Array<{ columns: string[]; values: unknown[][] }> {
  if (params.length === 0) {
    return database.exec(sql);
  }
  const stmt = database.prepare(sql);
  try {
    stmt.bind(params as (string | number | null)[]);
    const columns = stmt.getColumnNames();
    const values: unknown[][] = [];
    while (stmt.step()) {
      values.push(stmt.getAsObject() as unknown[]);
    }
    return [{ columns, values: values.map(v => columns.map(c => (v as Record<string, unknown>)[c])) }];
  } finally {
    stmt.free();
  }
}

export function run(database: Database, sql: string, params: unknown[] = []): Promise<{ lastID: number; changes: number }> {
  return new Promise((resolve, reject) => {
    try {
      if (params.length === 0) {
        database.run(sql);
      } else {
        const stmt = database.prepare(sql);
        try {
          stmt.bind(params as (string | number | null)[]);
          stmt.step();
        } finally {
          stmt.free();
        }
      }
      const lastID = (database.exec('SELECT last_insert_rowid() as id')[0]?.values[0]?.[0] as number) || 0;
      const changes = (database.exec('SELECT changes() as c')[0]?.values[0]?.[0] as number) || 0;
      saveDatabase(database);
      resolve({ lastID, changes });
    } catch (err) {
      reject(err);
    }
  });
}

export function get<T>(database: Database, sql: string, params: unknown[] = []): Promise<T | null> {
  return new Promise((resolve, reject) => {
    try {
      const results = bindAndExecute(database, sql, params);
      const rows = resultToObjects(results);
      resolve((rows[0] as T) || null);
    } catch (err) {
      reject(err);
    }
  });
}

export function all<T>(database: Database, sql: string, params: unknown[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    try {
      const results = bindAndExecute(database, sql, params);
      const rows = resultToObjects(results);
      resolve(rows as T[]);
    } catch (err) {
      reject(err);
    }
  });
}
