import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { verifyPassword } from './passwords.ts';
import { transaction } from './database.ts';
import { loginBody } from './validation.ts';
import { ApiError } from './errors.ts';
import { cookieName, cookieOptions, issueSession, requireSession, revokeSession, sessionDuration } from './sessions.ts';

export function loginLimit(now: () => number): RequestHandler {
  const attempts = new Map<string, { count: number; expires: number }>();
  return (request, response, next) => {
    if (request.method !== 'POST') { next(); return; }
    const time = now();
    for (const [key, value] of attempts) if (value.expires <= time) attempts.delete(key);
    const ip = request.ip ?? request.socket.remoteAddress ?? 'unknown';
    const value = attempts.get(ip) ?? { count: 0, expires: time + 15 * 60 * 1000 };
    if (value.count >= 10) {
      response.setHeader('Retry-After', String(Math.ceil((value.expires - time) / 1000)));
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Слишком много попыток входа. Попробуйте позже.');
    }
    value.count++;
    attempts.set(ip, value);
    next();
  };
}

export function authRoutes(db: DatabaseSync, now: () => number, secureCookie: boolean) {
  const router = Router();
  router.post('/login', async (request, response) => {
    const credentials = loginBody(request.body);
    const owner = db.prepare('SELECT email, password_hash FROM owner WHERE id = 1').get();
    const dummyHash = `scrypt$32768$8$3$${'00'.repeat(16)}$${'00'.repeat(64)}`;
    const valid = await verifyPassword(credentials.password, owner ? String(owner.password_hash) : dummyHash);
    const wrongCredentials = () => new ApiError(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль');
    if (!owner || owner.email !== credentials.email || !valid) throw wrongCredentials();
    const token = transaction(db, () => {
      // Смена пароля во время scrypt не должна разрешать вход со старым паролем.
      const latest = db.prepare('SELECT password_hash FROM owner WHERE id = 1').get();
      if (latest?.password_hash !== owner.password_hash) throw wrongCredentials();
      revokeSession(db, request);
      return issueSession(db, now());
    });
    response.cookie(cookieName, token, { ...cookieOptions(secureCookie), maxAge: sessionDuration });
    response.json({ user: { email: String(owner.email) } });
  });
  router.get('/me', requireSession(db, now), (_request, response) => response.json({ user: response.locals.user }));
  router.post('/logout', (request, response) => {
    revokeSession(db, request);
    response.clearCookie(cookieName, cookieOptions(secureCookie));
    response.status(204).end();
  });
  return router;
}
