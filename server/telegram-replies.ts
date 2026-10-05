import type { Book, BookFilter, LibrarySummary } from '../src/types.ts';
import { statusLabels } from '../src/books.ts';

export interface TelegramMessage {
  chat: { id: number; type: string };
  from?: { id: number; is_bot?: boolean };
  text?: string;
}

interface LibraryReader {
  books: (query?: string, status?: BookFilter) => Book[];
  summary: () => LibrarySummary;
}

const help = 'BookShelf — ваша книжная полка\n\n/summary — статус книг\n/reading — что читаю\n/planned — что хочу прочитать\n/finished — что прочитано\n/search запрос — поиск по названию или автору\n/help — помощь\n\nДобавление и смена статуса доступны на сайте.';

export function packMessages(records: string[], limit = 3500): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const record of records) {
    if (record.length > limit) {
      if (current) { chunks.push(current); current = ''; }
      for (const character of record) {
        if (current.length + character.length > limit) { chunks.push(current); current = ''; }
        current += character;
      }
      continue;
    }
    if (current && current.length + 2 + record.length > limit) { chunks.push(current); current = ''; }
    current += (current ? '\n\n' : '') + record;
  }
  if (current) chunks.push(current);
  return chunks;
}

export function replyToMessage(message: TelegramMessage, allowedId: number, reader: LibraryReader): string[] | null {
  if (message.chat.type !== 'private' || !message.from || message.from.is_bot) return null;
  if (message.from.id !== allowedId || message.chat.id !== allowedId) return ['Доступ закрыт'];
  if (typeof message.text !== 'string') return null;
  const text = message.text.trim();
  const normalized = text.toLocaleLowerCase('ru');
  const command = normalized.replace(/@[a-z0-9_]+(?=\s|$)/, '');
  if (['/start', '/help', 'помощь'].includes(command)) return [help];
  try {
    if (['/summary', 'статус книг', 'моя полка'].includes(command)) {
      const summary = reader.summary();
      return [`Всего книг: ${summary.total}\nХочу прочитать: ${summary.planned}\nЧитаю: ${summary.reading}\nПрочитано: ${summary.finished}`];
    }
    const statuses: Record<string, BookFilter> = {
      '/reading': 'reading', 'что я читаю?': 'reading',
      '/planned': 'planned', 'что хочу прочитать?': 'planned',
      '/finished': 'finished', 'что я прочитал?': 'finished',
    };
    const search = /^\/search(?:@[a-z0-9_]+)?(?:\s+([\s\S]*))?$/i.exec(text);
    let books: Book[];
    if (search) {
      const query = (search[1] ?? '').trim();
      if (!query) return ['Укажите запрос: /search название или автор'];
      if (query.length > 120) return ['Поисковый запрос должен быть не длиннее 120 символов.'];
      books = reader.books(query);
    } else if (statuses[command]) books = reader.books('', statuses[command]);
    else return ['Не понял сообщение. Используйте команды:\n\n' + help];
    if (!books.length) return [search ? 'Книги не найдены.' : 'В этом статусе пока нет книг.'];
    return packMessages(books.map(book => `${book.title}\nАвтор: ${book.author}\nСтатус: ${statusLabels[book.status]}`));
  } catch { return ['Полка временно недоступна. Попробуйте позже.']; }
}
