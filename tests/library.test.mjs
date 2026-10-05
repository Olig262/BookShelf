import assert from 'node:assert/strict';
import test from 'node:test';
import { changeBookStatus, filterBooks, summarizeBooks, validateBookDraft } from '../src/library.ts';

test('counts each status in a mixed library', () => {
  const books = [
    { id: '1', title: 'Книга А', author: 'Автор А', status: 'planned' },
    { id: '2', title: 'Книга Б', author: 'Автор Б', status: 'reading' },
    { id: '3', title: 'Книга В', author: 'Автор В', status: 'finished' },
    { id: '4', title: 'Книга Г', author: 'Автор Г', status: 'finished' },
  ];
  assert.deepEqual(summarizeBooks(books), {
    total: 4, planned: 1, reading: 1, finished: 2,
  });
});

test('returns zero counts for an empty library', () => {
  assert.deepEqual(summarizeBooks([]), {
    total: 0, planned: 0, reading: 0, finished: 0,
  });
});

test('recalculates counts from changed data without changing the input', () => {
  const books = Object.freeze([
    Object.freeze({ id: '1', title: 'Книга А', author: 'Автор А', status: 'reading' }),
    Object.freeze({ id: '2', title: 'Книга Б', author: 'Автор Б', status: 'reading' }),
  ]);
  assert.deepEqual(summarizeBooks(books), {
    total: 2, planned: 0, reading: 2, finished: 0,
  });
  const changedBooks = books.map((book, index) =>
    index === 0 ? { ...book, status: 'finished' } : book,
  );
  assert.deepEqual(summarizeBooks(changedBooks), {
    total: 2, planned: 0, reading: 1, finished: 1,
  });
  assert.equal(books[0].status, 'reading');
});

const searchBooks = Object.freeze([
  Object.freeze({ id: 'planned', title: 'Как устроены привычки', author: 'Михаил Леснов', status: 'planned' }),
  Object.freeze({ id: 'reading', title: 'Карта тихих мест', author: 'Павел Берегов', status: 'reading' }),
  Object.freeze({ id: 'finished', title: 'Дом на краю леса', author: 'Виктор Туманов', status: 'finished' }),
]);

test('search matches title and author regardless of case and edge spaces', () => {
  assert.deepEqual(filterBooks(searchBooks, '  ЛЕС  ', 'all').map(book => book.id), ['planned', 'finished']);
  assert.deepEqual(filterBooks(searchBooks, 'БЕРЕГОВ', 'all').map(book => book.id), ['reading']);
});

test('search and status filter apply together and preserve order', () => {
  assert.deepEqual(filterBooks(searchBooks, 'лес', 'finished').map(book => book.id), ['finished']);
  assert.deepEqual(filterBooks(searchBooks, 'лес', 'reading'), []);
});

test('blank search and all status restore the full library', () => {
  assert.deepEqual(filterBooks(searchBooks, '   ', 'all'), searchBooks);
  assert.deepEqual(filterBooks(searchBooks, '', 'reading').map(book => book.id), ['reading']);
});

test('missing matches and empty library return an empty list', () => {
  assert.deepEqual(filterBooks(searchBooks, 'несуществующая книга', 'all'), []);
  assert.deepEqual(filterBooks([], 'лес', 'finished'), []);
});

test('book draft trims title and author and preserves chosen status', () => {
  const result = validateBookDraft({ title: '  Новая книга  ', author: '  Новый автор  ', status: 'reading' });
  assert.deepEqual(result.values, { title: 'Новая книга', author: 'Новый автор', status: 'reading' });
  assert.deepEqual(result.errors, {});
});

test('empty and whitespace-only book fields produce field errors', () => {
  const result = validateBookDraft({ title: '  ', author: '', status: 'planned' });
  assert.equal(result.errors.title, 'Введите название книги');
  assert.equal(result.errors.author, 'Введите автора');
});

test('accepts title and author at exact length limits', () => {
  const result = validateBookDraft({ title: 'К'.repeat(120), author: 'А'.repeat(80), status: 'finished' });
  assert.deepEqual(result.errors, {});
});

test('rejects title and author exceeding length limits', () => {
  const result = validateBookDraft({ title: 'К'.repeat(121), author: 'А'.repeat(81), status: 'planned' });
  assert.ok(result.errors.title);
  assert.ok(result.errors.author);
});

test('length limits are evaluated after trimming edge spaces', () => {
  const result = validateBookDraft({ title: ` ${'К'.repeat(120)} `, author: ` ${'А'.repeat(80)} `, status: 'planned' });
  assert.deepEqual(result.errors, {});
  assert.equal(result.values.title.length, 120);
  assert.equal(result.values.author.length, 80);
});

test('status change preserves order and fields without mutating the original books', () => {
  const updated = changeBookStatus(searchBooks, 'planned', 'finished');
  assert.deepEqual(updated.map(book => book.id), ['planned', 'reading', 'finished']);
  assert.deepEqual(updated[0], { ...searchBooks[0], status: 'finished' });
  assert.equal(searchBooks[0].status, 'planned');
  assert.deepEqual(summarizeBooks(updated), { total: 3, planned: 0, reading: 1, finished: 2 });
  assert.deepEqual(filterBooks(updated, '', 'planned'), []);
});

test('choosing the same status preserves the existing book object', () => {
  const updated = changeBookStatus(searchBooks, 'reading', 'reading');
  assert.equal(updated[1], searchBooks[1]);
});
