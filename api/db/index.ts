import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';

let db: sqlite3.Database | null = null;

function getDatabasePath(): string {
  const dbDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  return path.join(dbDir, 'queue_system.db');
}

async function executeSqlFile(db: sqlite3.Database, filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const sql = fs.readFileSync(filePath, 'utf8');
    const statements = sql.split(';').filter(stmt => stmt.trim());
    
    const executeNext = (index: number) => {
      if (index >= statements.length) {
        resolve();
        return;
      }
      
      const stmt = statements[index].trim();
      if (!stmt) {
        executeNext(index + 1);
        return;
      }
      
      db.run(stmt, (err) => {
        if (err) {
          console.error('SQL Error:', stmt.substring(0, 50));
          reject(err);
          return;
        }
        executeNext(index + 1);
      });
    };
    
    executeNext(0);
  });
}

async function initializeSchedules(db: sqlite3.Database): Promise<void> {
  return new Promise((resolve, reject) => {
    const today = new Date();
    const windows = [1, 2, 3, 4, 5];
    const dates: string[] = [];
    
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      dates.push(d.toISOString().split('T')[0]);
    }
    
    const stmt = db.prepare(
      `INSERT INTO schedules (window_id, date, start_time, end_time, type)
       VALUES (?, ?, ?, ?, ?)`
    );
    
    let remaining = windows.length * dates.length * 2;
    
    if (remaining === 0) {
      resolve();
      return;
    }
    
    const onComplete = () => {
      remaining--;
      if (remaining === 0) {
        stmt.finalize();
        resolve();
      }
    };
    
    for (const windowId of windows) {
      for (const date of dates) {
        stmt.run(windowId, date, '09:00:00', '12:00:00', '工作', onComplete);
        stmt.run(windowId, date, '13:30:00', '17:00:00', '工作', onComplete);
      }
    }
  });
}

async function initializeDatabase(): Promise<sqlite3.Database> {
  const dbPath = getDatabasePath();
  const isNew = !fs.existsSync(dbPath);
  
  return new Promise((resolve, reject) => {
    const database = new sqlite3.Database(dbPath, async (err) => {
      if (err) {
        reject(err);
        return;
      }
      
      database.run('PRAGMA journal_mode = WAL');
      database.run('PRAGMA foreign_keys = ON');
      
      if (isNew) {
        try {
          await executeSqlFile(database, path.join(process.cwd(), 'migrations', '001_initial_schema.sql'));
          await executeSqlFile(database, path.join(process.cwd(), 'migrations', '002_seed_data.sql'));
          await initializeSchedules(database);
          resolve(database);
        } catch (initErr) {
          reject(initErr);
        }
      } else {
        resolve(database);
      }
    });
  });
}

export async function getDb(): Promise<sqlite3.Database> {
  if (!db) {
    db = await initializeDatabase();
  }
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

export function run(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<{ lastID: number; changes: number }> {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

export function get<T>(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<T | null> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve((row as T) || null);
    });
  });
}

export function all<T>(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
}

export function prepare(db: sqlite3.Database, sql: string): sqlite3.Statement {
  return db.prepare(sql);
}
