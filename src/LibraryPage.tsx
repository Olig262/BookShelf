import type { JSX, MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { statusLabels } from './books';
import { filterBooks, summarizeBooks } from './library';
import { AddBookDialog } from './AddBookDialog';
import type { Book, BookDraft, BookFilter, ReadingStatus } from './types';
import { apiRequest, ApiClientError, errorMessage } from './api';
import { useApiScope } from './useApiScope';

interface LibraryPageProps {
  email: string;
  onLogout: () => void;
  onExpired: () => void;
}

export function LibraryPage({ email, onLogout, onExpired }: LibraryPageProps): JSX.Element {
  const [books, setBooks] = useState<Book[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const pending = useRef(new Set<string>());
  const logoutPending = useRef(false);
  const scope = useApiScope();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const opener = useRef<HTMLButtonElement | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<BookFilter>('all');
  const searchInput = useRef<HTMLInputElement>(null);
  const summary = summarizeBooks(books ?? []);
  const visibleBooks = filterBooks(books ?? [], query, status);
  const hasFilters = query !== '' || status !== 'all';

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([scope.current.signal, controller.signal]);
    setLoadError('');
    apiRequest<{ books: Book[] }>('/api/books', { signal })
      .then(data => { if (!signal.aborted) setBooks(data.books); })
      .catch(error => {
        if (signal.aborted) return;
        if (error instanceof ApiClientError && error.status === 401) onExpired();
        else setLoadError(errorMessage(error));
      });
    return () => controller.abort();
  }, [retry]);

  async function logout() {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setLoggingOut(true);
    setActionError('');
    const signal = scope.current.signal;
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', signal });
      if (!signal.aborted) onLogout();
    } catch (error) {
      if (!signal.aborted) setActionError(errorMessage(error));
    } finally {
      logoutPending.current = false;
      if (!signal.aborted) setLoggingOut(false);
    }
  }

  async function updateStatus(id: string, value: ReadingStatus) {
    if (pending.current.has(id) || logoutPending.current) return;
    pending.current.add(id);
    setPendingIds(new Set(pending.current));
    setActionError('');
    const signal = scope.current.signal;
    try {
      const data = await apiRequest<{ book: Book }>(`/api/books/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status: value }, signal });
      if (!signal.aborted) setBooks(current => current?.map(book => book.id === id ? data.book : book) ?? null);
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ApiClientError && error.status === 401) onExpired();
      else setActionError(errorMessage(error));
    } finally {
      pending.current.delete(id);
      if (!signal.aborted) setPendingIds(new Set(pending.current));
    }
  }

  function openDialog(event: MouseEvent<HTMLButtonElement>) {
    opener.current = event.currentTarget;
    setNotice('');
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    opener.current?.focus();
  }

  async function addBook(draft: BookDraft) {
    const signal = scope.current.signal;
    try {
      const data = await apiRequest<{ book: Book }>('/api/books', { method: 'POST', body: draft, signal });
      if (signal.aborted) return;
      setBooks(current => [data.book, ...(current ?? [])]);
      setNotice('Книга добавлена');
    } catch (error) {
      if (!signal.aborted && error instanceof ApiClientError && error.status === 401) onExpired();
      throw error;
    }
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
          <button className="primary-button" type="button" onClick={openDialog} disabled={books === null || loggingOut}>Добавить книгу</button>
          <div className="user-actions">
            <span className="user-email">{email}</span>
            <button className="secondary-button" type="button" onClick={logout} disabled={loggingOut}>{loggingOut ? 'Выходим…' : 'Выйти'}</button>
          </div>
        </div>
      </header>
      {actionError && <p className="action-error" role="alert">{actionError}</p>}

      {books === null ? (
        <section className="library loading-state" aria-live="polite">
          <p>{loadError || 'Загружаем книги…'}</p>
          {loadError && <button className="secondary-button state-retry" onClick={() => setRetry(value => value + 1)}>Повторить</button>}
        </section>
      ) : <>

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
                    disabled={pendingIds.has(book.id) || loggingOut}
                    aria-busy={pendingIds.has(book.id)}
                    onChange={(event) => void updateStatus(book.id, event.target.value as ReadingStatus)}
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
      </>}
      {dialogOpen && <AddBookDialog onAdd={addBook} onClose={closeDialog} />}
    </main>
  );
}
