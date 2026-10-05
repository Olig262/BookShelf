import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './database.ts';
import { bookBody, objectBody, readingStatus } from './validation.ts';
import { ApiError } from './errors.ts';
import { readLibrary } from './library-read.ts';

export function bookRoutes(db: DatabaseSync) {
  const router = Router();
  const columns = 'id, title, author, status';
  router.get('/', (_request, response) => {
    response.json({ books: readLibrary(db) });
  });
  router.post('/', (request, response) => {
    const draft = bookBody(request.body);
    const book = { id: randomUUID(), ...draft };
    transaction(db, () => {
      db.prepare(`INSERT INTO books (id, title, author, status, position)
        VALUES (?, ?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM books))`)
        .run(book.id, book.title, book.author, book.status);
    });
    response.status(201).json({ book });
  });
  router.patch('/:id/status', (request, response) => {
    const body = objectBody(request.body, ['status']);
    const status = readingStatus(body.status);
    const id = String(request.params.id);
    const book = transaction(db, () => {
      const existing = db.prepare(`SELECT ${columns} FROM books WHERE id = ?`).get(id);
      if (!existing) throw new ApiError(404, 'BOOK_NOT_FOUND', 'Книга не найдена.');
      if (existing.status !== status) db.prepare('UPDATE books SET status = ? WHERE id = ?').run(status, id);
      return { ...existing, status };
    });
    response.json({ book });
  });
  return router;
}
