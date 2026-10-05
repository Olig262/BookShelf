import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './database.ts';
import { hashPassword } from './passwords.ts';

export function normalizeOwnerEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Введите корректный email.');
  return value;
}

export async function createOwner(db: DatabaseSync, email: string, password: string): Promise<void> {
  const normalized = normalizeOwnerEmail(email);
  if (db.prepare('SELECT id FROM owner').get()) throw new Error('Владелец уже существует. Используйте owner:password.');
  const hash = await hashPassword(password);
  transaction(db, () => {
    if (db.prepare('SELECT id FROM owner').get()) throw new Error('Владелец уже существует.');
    db.prepare('INSERT INTO owner (id, email, password_hash) VALUES (1, ?, ?)').run(normalized, hash);
  });
}

export async function changeOwnerPassword(db: DatabaseSync, password: string): Promise<void> {
  if (!db.prepare('SELECT id FROM owner').get()) throw new Error('Сначала создайте владельца: owner:create.');
  const hash = await hashPassword(password);
  transaction(db, () => {
    db.prepare('UPDATE owner SET password_hash = ? WHERE id = 1').run(hash);
    db.exec('DELETE FROM sessions');
  });
}
