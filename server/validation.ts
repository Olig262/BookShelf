import { ApiError } from './errors.ts';
import { validateBookDraft } from '../src/library.ts';
import type { BookDraft, ReadingStatus } from '../src/types.ts';

export function objectBody(input: unknown, allowedKeys: string[]): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'VALIDATION_ERROR', 'Ожидается объект JSON.');
  if (Object.keys(input).some(key => !allowedKeys.includes(key))) throw new ApiError(400, 'VALIDATION_ERROR', 'Запрос содержит неподдерживаемые поля.');
  return input as Record<string, unknown>;
}

export function readingStatus(input: unknown): ReadingStatus {
  if (input !== 'planned' && input !== 'reading' && input !== 'finished') {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Проверьте поля', { status: 'Выберите допустимый статус чтения' });
  }
  return input;
}

export function bookBody(input: unknown): BookDraft {
  const body = objectBody(input, ['title', 'author', 'status']);
  const fields: Record<string, string> = {};
  if (typeof body.title !== 'string') fields.title = 'Введите название книги';
  if (typeof body.author !== 'string') fields.author = 'Введите автора';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Проверьте поля', fields);
  const draft = validateBookDraft({ title: body.title as string, author: body.author as string, status: readingStatus(body.status) });
  if (Object.keys(draft.errors).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Проверьте поля', draft.errors);
  return draft.values;
}

export function loginBody(input: unknown): { email: string; password: string } {
  const body = objectBody(input, ['email', 'password']);
  const fields: Record<string, string> = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email) fields.email = 'Введите email';
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Введите корректный email';
  if (typeof body.password !== 'string' || !body.password) fields.password = 'Введите пароль';
  else if (body.password.length > 128) fields.password = 'Пароль должен быть не длиннее 128 символов';
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Проверьте поля', fields);
  return { email, password: body.password as string };
}
