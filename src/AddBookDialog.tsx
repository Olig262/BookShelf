import { useEffect, useRef, useState } from 'react';
import type { FormEvent, JSX, KeyboardEvent } from 'react';
import { statusLabels } from './books';
import { validateBookDraft } from './library';
import type { BookDraft, BookErrors, ReadingStatus } from './types';

interface AddBookDialogProps {
  onAdd: (draft: BookDraft) => void;
  onClose: () => void;
}

export function AddBookDialog({ onAdd, onClose }: AddBookDialogProps): JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const authorInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<BookDraft>({ title: '', author: '', status: 'planned' });
  const [errors, setErrors] = useState<BookErrors>({});

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    titleInput.current?.focus();
  }, []);

  function closeDialog() {
    dialog.current?.close();
  }

  function keepFocusInside(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return;

    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, input, select'));
    const first = controls[0];
    const last = controls[controls.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  function submitBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateBookDraft(draft);
    setErrors(result.errors);

    if (result.errors.title || result.errors.author) {
      if (result.errors.title) titleInput.current?.focus();
      else authorInput.current?.focus();
      return;
    }

    onAdd(result.values);
    closeDialog();
  }

  return (
    <dialog ref={dialog} className="book-dialog" aria-labelledby="add-book-title" onClose={onClose} onKeyDown={keepFocusInside}>
      <form noValidate onSubmit={submitBook}>
        <div className="dialog-header">
          <h2 id="add-book-title">Добавить книгу</h2>
          <button className="close-button" type="button" aria-label="Закрыть диалог" onClick={closeDialog}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="dialog-fields">
          <div className="field">
            <label htmlFor="new-book-title">Название</label>
            <input
              ref={titleInput}
              id="new-book-title"
              value={draft.title}
              maxLength={120}
              required
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? 'title-error' : undefined}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
            {errors.title && <p className="field-error" id="title-error">{errors.title}</p>}
          </div>
          <div className="field">
            <label htmlFor="new-book-author">Автор</label>
            <input
              ref={authorInput}
              id="new-book-author"
              value={draft.author}
              maxLength={80}
              required
              aria-invalid={Boolean(errors.author)}
              aria-describedby={errors.author ? 'author-error' : undefined}
              onChange={(event) => setDraft({ ...draft, author: event.target.value })}
            />
            {errors.author && <p className="field-error" id="author-error">{errors.author}</p>}
          </div>
          <div className="field">
            <label htmlFor="new-book-status">Статус</label>
            <select
              id="new-book-status"
              value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value as ReadingStatus })}
            >
              <option value="planned">{statusLabels.planned}</option>
              <option value="reading">{statusLabels.reading}</option>
              <option value="finished">{statusLabels.finished}</option>
            </select>
          </div>
        </div>
        <div className="dialog-actions">
          <button className="secondary-button" type="button" onClick={closeDialog}>Отмена</button>
          <button className="primary-button" type="submit">Добавить</button>
        </div>
      </form>
    </dialog>
  );
}
