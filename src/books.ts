import type { Book, ReadingStatus } from './types.ts';

export const statusLabels: Record<ReadingStatus, string> = {
  planned: 'Хочу прочитать',
  reading: 'Читаю',
  finished: 'Прочитано',
};

export const demoBooks: Book[] = [
  { id: 'demo-01', title: 'Город за горизонтом', author: 'Анна Северова', status: 'planned' },
  { id: 'demo-02', title: 'Как устроены привычки', author: 'Михаил Леснов', status: 'planned' },
  { id: 'demo-03', title: 'Письма из мая', author: 'Елена Речная', status: 'planned' },
  { id: 'demo-04', title: 'Карта тихих мест', author: 'Павел Берегов', status: 'reading' },
  { id: 'demo-05', title: 'Маленькие шаги каждый день', author: 'Ольга Луговая', status: 'reading' },
  { id: 'demo-06', title: 'Дом на краю леса', author: 'Виктор Туманов', status: 'finished' },
  { id: 'demo-07', title: 'Разговоры о простом', author: 'Ирина Светлова', status: 'finished' },
  { id: 'demo-08', title: 'Путешествие без маршрута', author: 'Денис Ветров', status: 'finished' },
];
