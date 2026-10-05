import type { Book, BookDraft, BookErrors, BookFilter, LibrarySummary, ReadingStatus } from './types.ts';

export function validateBookDraft(draft: BookDraft): { values: BookDraft; errors: BookErrors } {
  const values = { ...draft, title: draft.title.trim(), author: draft.author.trim() };
  const errors: BookErrors = {};

  if (!values.title) errors.title = 'Введите название книги';
  else if (values.title.length > 120) errors.title = 'Название должно быть не длиннее 120 символов';

  if (!values.author) errors.author = 'Введите автора';
  else if (values.author.length > 80) errors.author = 'Имя автора должно быть не длиннее 80 символов';

  return { values, errors };
}

export function changeBookStatus(books: readonly Book[], id: string, status: ReadingStatus): Book[] {
  return books.map((book) => book.id === id && book.status !== status ? { ...book, status } : book);
}

export function filterBooks(books: readonly Book[], query: string, status: BookFilter): Book[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('ru');

  return books.filter((book) => {
    const matchesStatus = status === 'all' || book.status === status;
    const matchesQuery = book.title.toLocaleLowerCase('ru').includes(normalizedQuery)
      || book.author.toLocaleLowerCase('ru').includes(normalizedQuery);

    return matchesStatus && matchesQuery;
  });
}

export function summarizeBooks(books: readonly Book[]): LibrarySummary {
  const summary: LibrarySummary = {
    total: books.length,
    planned: 0,
    reading: 0,
    finished: 0,
  };

  for (const book of books) {
    summary[book.status] += 1;
  }

  return summary;
}
