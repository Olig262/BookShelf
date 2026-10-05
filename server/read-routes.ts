import { Router } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { ApiError } from './errors.ts';
import { readingStatus } from './validation.ts';
import { readLibrary, readSummary } from './library-read.ts';

export function readRoutes(db: DatabaseSync, token: string | undefined) {
  const router = Router();
  const hash = (value: string) => createHash('sha256').update(value).digest();
  router.use((request, response, next) => {
    const authorization = request.get('Authorization') ?? '';
    const match = /^Bearer ([a-f0-9]{64})$/.exec(authorization);
    if (!token || !match || !timingSafeEqual(hash(match[1]!), hash(token))) throw new ApiError(401, 'UNAUTHORIZED', 'Нужен действующий токен чтения.');
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET');
      throw new ApiError(405, 'READ_ONLY', 'Этот API разрешает только чтение.');
    }
    next();
  });
  router.get('/books', (request, response) => {
    const { query, status } = request.query;
    if (query !== undefined && (typeof query !== 'string' || query.length > 120)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Поисковый запрос должен быть строкой до 120 символов.');
    }
    const filter = status === undefined ? 'all' : readingStatus(status);
    response.json({ books: readLibrary(db, query as string | undefined, filter) });
  });
  router.get('/summary', (_request, response) => response.json(readSummary(db)));
  return router;
}
