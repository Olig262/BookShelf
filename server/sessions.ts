import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Request, RequestHandler, CookieOptions } from 'express';
import { ApiError } from './errors.ts';

export const cookieName = 'bookshelf_session';
export const sessionDuration = 7 * 24 * 60 * 60 * 1000;
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export function sessionCookie(request: Request): string | undefined {
  const values = (request.headers.cookie ?? '').split(';').map(part => part.trim()).filter(part => part.startsWith(`${cookieName}=`));
  if (values.length !== 1) return undefined;
  const token = values[0]!.slice(cookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}

export function cookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', path: '/', secure };
}

export function currentUser(db: DatabaseSync, request: Request, now: number): { email: string } | undefined {
  const token = sessionCookie(request);
  if (!token) return undefined;
  const row = db.prepare(`SELECT owner.email FROM sessions JOIN owner ON owner.id = sessions.owner_id
    WHERE token_hash = ? AND expires_at > ?`).get(tokenHash(token), now);
  return row ? { email: String(row.email) } : undefined;
}

export function requireSession(db: DatabaseSync, now: () => number): RequestHandler {
  return (request, response, next) => {
    const user = currentUser(db, request, now());
    if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Войдите в аккаунт.');
    response.locals.user = user;
    next();
  };
}

export function revokeSession(db: DatabaseSync, request: Request): void {
  const token = sessionCookie(request);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
}

export function issueSession(db: DatabaseSync, now: number): string {
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('INSERT INTO sessions (token_hash, owner_id, created_at, expires_at) VALUES (?, 1, ?, ?)')
    .run(tokenHash(token), now, now + sessionDuration);
  return token;
}
