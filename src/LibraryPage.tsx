import type { JSX, MouseEvent } from 'react';
import { useRef, useState } from 'react';
import { demoBooks, statusLabels } from './books';
import { changeBookStatus, filterBooks, summarizeBooks } from './library';
import { AddBookDialog } from './AddBookDialog';
import type { Book, BookDraft, BookFilter, ReadingStatus } from './types';

interface LibraryPageProps {
  email: string;
  onLogout: () => void;
}

export function LibraryPage({ email, onLogout }: LibraryPageProps): JSX.Element {
  const [books, setBooks] = useState<Book[]>(() => demoBooks.map((book) => ({ ...book })));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const opener = useRef<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<BookFilter>('all');
  const searchInput = useRef<HTMLInputElement>(null);
  const summary = summarizeBooks(books);
  const visibleBooks = filterBooks(books, query, status);
  const hasFilters = query !== '' || status !== 'all';

  function openDialog(event: MouseEvent<HTMLButtonElement>) {
    opener.current = event.currentTarget;
    setNotice('');
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    opener.current?.focus();
  }

  function addBook(draft: BookDraft) {
    const newBook: Book = { ...draft, id: crypto.randomUUID() };
    setBooks((current) => [newBook, ...current]);
    setNotice('Книга добавлена');
  }

  function resetFilters() {
    setQuery('');
    setStatus('all');
    searchInput.current?.focus();
  }
  const metrics = [
    { key: 'total', label: 'Всего книг', value: summary.total },
    { key: 'planned', label: statusLabels.planned, value: summary.planned },
    { key: 'reading', label: statusLabels.reading, value: summary.reading },
    { key: 'finished', label: statusLabels.finished, value: summary.finished },
  ];

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <h1>BookShelf</h1>
          </div>
          <p className="subtitle">Личная книжная полка</p>
        </div>
        <div className="header-actions">
          <button className="primary-button" type="button" onClick={openDialog}>Добавить книгу</button>
          <div className="user-actions">
            <span className="user-email">{email}</span>
            <button className="secondary-button" type="button" onClick={onLogout}>Выйти</button>
          </div>
        </div>
      </header>
      <p className="library-demo-note">Демо · данные сбрасываются при обновлении</p>

      <section className="summary" aria-label="Сводка по книжной полке">
        <dl className="summary-grid">
          {metrics.map((metric) => (
            <div className={`metric metric--${metric.key}`} key={metric.key}>
              <dt>{metric.label}</dt>
              <dd>{metric.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className={`confirmation${notice ? ' confirmation--visible' : ''}`} role="status" aria-live="polite">
        {notice}
      </p>

      <section className="library" aria-labelledby="library-title">
        <div className="library-header">
          <h2 id="library-title">Книги на полке</h2>
          <p className="library-count" role="status" aria-live="polite">
            Показано: {visibleBooks.length} из {summary.total}
          </p>
        </div>
        <div className="library-toolbar">
          <div className="field">
            <label htmlFor="book-query">Поиск по полке</label>
            <input
              ref={searchInput}
              id="book-query"
              type="search"
              placeholder="Название или автор"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-controls="library-results"
            />
          </div>
          <div className="field">
            <label htmlFor="book-filter">Статус чтения</label>
            <select
              id="book-filter"
              value={status}
              onChange={(event) => setStatus(event.target.value as BookFilter)}
              aria-controls="library-results"
            >
              <option value="all">Все</option>
              <option value="planned">{statusLabels.planned}</option>
              <option value="reading">{statusLabels.reading}</option>
              <option value="finished">{statusLabels.finished}</option>
            </select>
          </div>
          {hasFilters && (
            <button className="secondary-button toolbar-reset" type="button" onClick={resetFilters}>
              Сбросить
            </button>
          )}
        </div>
        <div id="library-results">
        {books.length === 0 ? (
          <div className="empty-results">
            <h3>На полке пока нет книг</h3>
            <button className="primary-button empty-add" type="button" onClick={openDialog}>Добавить книгу</button>
          </div>
        ) : visibleBooks.length === 0 ? (
          <div className="empty-results">
            <h3>Книги не найдены</h3>
            <p>Попробуйте другое название, автора или статус.</p>
            <button className="secondary-button" type="button" onClick={resetFilters}>
              Сбросить поиск и фильтр
            </button>
          </div>
        ) : (
          <>
            <div className="list-columns" aria-hidden="true">
              <span>Название</span>
              <span>Автор</span>
              <span>Статус</span>
            </div>
            <ul className="book-list">
              {visibleBooks.map((book) => (
                <li className="book-row" key={book.id}>
                  <h3 className="book-title">{book.title}</h3>
                  <p className="book-author">{book.author}</p>
                  <select
                    className={`book-status book-status--${book.status}`}
                    aria-label={`Статус книги «${book.title}»`}
                    value={book.status}
                    onChange={(event) => setBooks((current) => changeBookStatus(current, book.id, event.target.value as ReadingStatus))}
                  >
                    <option value="planned">{statusLabels.planned}</option>
                    <option value="reading">{statusLabels.reading}</option>
                    <option value="finished">{statusLabels.finished}</option>
                  </select>
                </li>
              ))}
            </ul>
          </>
        )}
        </div>
      </section>
      {dialogOpen && <AddBookDialog onAdd={addBook} onClose={closeDialog} />}
    </main>
  );
}
