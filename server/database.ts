import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoBooks } from '../src/books.ts';

const projectDirectory = fileURLToPath(new URL('../', import.meta.url));

export function openReadDatabase(path = process.env.DATABASE_PATH ?? 'data/bookshelf.sqlite'): DatabaseSync {
  return new DatabaseSync(resolve(projectDirectory, path), { readOnly: true, timeout: 5000 });
}

export function transaction<T>(db: DatabaseSync, operation: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function openDatabase(path = process.env.DATABASE_PATH ?? 'data/bookshelf.sqlite'): DatabaseSync {
  const databasePath = path === ':memory:' ? path : resolve(projectDirectory, path);
  if (path !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath, { timeout: 5000 });
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    transaction(db, () => {
      db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL
      ) STRICT`);
      const applied = (version: number) => Boolean(db.prepare('SELECT version FROM schema_migrations WHERE version = ?').get(version));
      const mark = (version: number) => db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run(version, new Date().toISOString());
      if (!applied(1)) {
        db.exec(`
          CREATE TABLE owner (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL
          ) STRICT;
          CREATE TABLE sessions (
            token_hash TEXT PRIMARY KEY,
            owner_id INTEGER NOT NULL REFERENCES owner(id) ON DELETE CASCADE,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
          ) STRICT;
          CREATE INDEX sessions_expiry ON sessions(expires_at);
          CREATE TABLE books (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
            author TEXT NOT NULL CHECK (length(author) BETWEEN 1 AND 80),
            status TEXT NOT NULL CHECK (status IN ('planned', 'reading', 'finished')),
            position INTEGER NOT NULL UNIQUE
          ) STRICT;
        `);
        mark(1);
      }
      if (!applied(2)) {
        const count = db.prepare('SELECT count(*) AS count FROM books').get()!;
        if (Number(count.count) === 0) {
          const insert = db.prepare('INSERT INTO books (id, title, author, status, position) VALUES (?, ?, ?, ?, ?)');
          demoBooks.forEach((book, index) => insert.run(book.id, book.title, book.author, book.status, demoBooks.length - index));
        }
        mark(2);
      }
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
