export type ReadingStatus = 'planned' | 'reading' | 'finished';
export type BookFilter = ReadingStatus | 'all';

export interface Book {
  id: string;
  title: string;
  author: string;
  status: ReadingStatus;
}

export interface LibrarySummary {
  total: number;
  planned: number;
  reading: number;
  finished: number;
}

export interface BookDraft {
  title: string;
  author: string;
  status: ReadingStatus;
}

export type BookErrors = Partial<Record<'title' | 'author', string>>;
