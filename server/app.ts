import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { authRoutes, loginLimit } from './auth-routes.ts';
import { bookRoutes } from './book-routes.ts';
import { requireSession } from './sessions.ts';
import { ApiError, handleApiError } from './errors.ts';
import { readRoutes } from './read-routes.ts';
import { isIP } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { mcpHttpRoute } from './mcp-http.ts';
import type { McpHttpOptions } from './mcp-http.ts';

interface AppOptions {
  origin?: string;
  secureCookie?: boolean;
  now?: () => number;
  readToken?: string;
  staticDirectory?: string;
  trustProxy?: string[];
  mcp?: McpHttpOptions;
}

export function createApp(db: DatabaseSync, options: AppOptions = {}) {
  const origin = options.origin ?? process.env.APP_ORIGIN ?? 'http://127.0.0.1:5174';
  if (new URL(origin).origin !== origin || !/^https?:/.test(origin)) throw new Error('APP_ORIGIN должен быть адресом сайта без пути и завершающего слеша.');
  const secureCookie = options.secureCookie ?? process.env.NODE_ENV === 'production';
  const now = options.now ?? Date.now;
  const app = express();
  app.disable('x-powered-by');
  const trustedProxies = options.trustProxy ?? (process.env.TRUST_PROXY ?? '').split(',').map(value => value.trim()).filter(Boolean);
  // Только явные IP/CIDR: не принимаем true, число переходов или широкие псевдонимы.
  for (const proxy of trustedProxies) {
    const [address, prefix, extra] = proxy.split('/');
    const version = isIP(address);
    if (!version || extra !== undefined || (prefix !== undefined && (!/^\d+$/.test(prefix) || Number(prefix) < 1 || Number(prefix) > (version === 4 ? 32 : 128)))) {
      throw new Error('TRUST_PROXY должен содержать IP или CIDR доверенного Traefik, разделённые запятыми.');
    }
  }
  app.set('trust proxy', trustedProxies.length ? trustedProxies : false);
  const readToken = options.readToken ?? process.env.BOOKSHELF_READ_TOKEN;
  const mcp = options.mcp ?? (process.env.MCP_HTTP_ENABLED === '1' ? {
    token: process.env.BOOKSHELF_MCP_TOKEN ?? '',
    apiUrl: `http://127.0.0.1:${process.env.PORT ?? '3000'}`,
  } : undefined);
  if (mcp) app.all('/mcp', mcpHttpRoute(mcp, readToken, origin));
  app.use('/api', (_request, response, next) => { response.setHeader('Cache-Control', 'no-store'); next(); });
  app.get('/api/health', (_request, response) => { response.json({ ok: true }); });
  app.use('/api/read', readRoutes(db, readToken));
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
  // Ни один неизвестный API-маршрут не должен попадать в выдачу HTML.
  app.use('/api', (_request, _response, next) => next(new ApiError(404, 'NOT_FOUND', 'Маршрут не найден.')));
  const staticDirectory = options.staticDirectory ?? (process.env.NODE_ENV === 'production'
    ? fileURLToPath(new URL('../dist/', import.meta.url)) : undefined);
  if (staticDirectory) {
    const directory = resolve(staticDirectory);
    if (!existsSync(resolve(directory, 'index.html'))) throw new Error('Production-сборка dist/index.html не найдена. Выполните npm run build.');
    app.use(express.static(directory, {
      index: false, dotfiles: 'ignore',
      setHeaders: (response, path) => response.setHeader('Cache-Control', path.includes(`${resolve(directory, 'assets')}`)
        ? 'public, max-age=31536000, immutable' : 'no-cache'),
    }));
    app.get('/', (_request, response) => {
      response.setHeader('Cache-Control', 'no-cache');
      response.sendFile(resolve(directory, 'index.html'));
    });
  }
  app.use((_request, _response, next) => next(new ApiError(404, 'NOT_FOUND', 'Маршрут не найден.')));
  app.use(handleApiError);
  return app;
}
