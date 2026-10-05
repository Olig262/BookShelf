import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { authRoutes, loginLimit } from './auth-routes.ts';
import { bookRoutes } from './book-routes.ts';
import { requireSession } from './sessions.ts';
import { ApiError, handleApiError } from './errors.ts';
import { readRoutes } from './read-routes.ts';

interface AppOptions {
  origin?: string;
  secureCookie?: boolean;
  now?: () => number;
  readToken?: string;
}

export function createApp(db: DatabaseSync, options: AppOptions = {}) {
  const origin = options.origin ?? process.env.APP_ORIGIN ?? 'http://127.0.0.1:5174';
  if (new URL(origin).origin !== origin || !/^https?:/.test(origin)) throw new Error('APP_ORIGIN должен быть адресом сайта без пути и завершающего слеша.');
  const secureCookie = options.secureCookie ?? process.env.NODE_ENV === 'production';
  const now = options.now ?? Date.now;
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (_request, response, next) => { response.setHeader('Cache-Control', 'no-store'); next(); });
  app.get('/api/health', (_request, response) => { response.json({ ok: true }); });
  app.use('/api/read', readRoutes(db, options.readToken ?? process.env.BOOKSHELF_READ_TOKEN));
  // Проверяем сессию до чтения и проверки тела запроса книг.
  app.use('/api/books', requireSession(db, now));
  app.use('/api', (request, _response, next) => {
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) {
      if (request.get('Origin') !== origin || request.get('X-BookShelf-Request') !== '1') {
        throw new ApiError(403, 'FORBIDDEN_ORIGIN', 'Запрос с этого источника запрещён.');
      }
      if (request.path !== '/auth/logout' && !request.is('application/json')) {
        throw new ApiError(400, 'INVALID_CONTENT_TYPE', 'Ожидается Content-Type: application/json.');
      }
    }
    next();
  });
  app.use('/api/auth/login', loginLimit(now));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', authRoutes(db, now, secureCookie));
  app.use('/api/books', bookRoutes(db));
  app.use((_request, _response, next) => next(new ApiError(404, 'NOT_FOUND', 'Маршрут не найден.')));
  app.use(handleApiError);
  return app;
}
