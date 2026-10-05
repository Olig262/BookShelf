import type { DatabaseSync } from 'node:sqlite';
import type { Book, BookFilter } from '../src/types.ts';
import { filterBooks, summarizeBooks } from '../src/library.ts';

export function readLibrary(db: DatabaseSync, query = '', status: BookFilter = 'all'): Book[] {
  const books = db.prepare('SELECT id, title, author, status FROM books ORDER BY position DESC').all() as unknown as Book[];
  return filterBooks(books, query, status);
}

export function readSummary(db: DatabaseSync) {
  const summary = summarizeBooks(readLibrary(db));
  return { ...summary, finishedPercent: summary.total ? Math.round(summary.finished / summary.total * 1000) / 10 : 0 };
}
