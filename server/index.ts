import { createApp } from './app.ts';
import { openDatabase } from './database.ts';

const portValue = process.env.PORT ?? '3000';
const port = Number(portValue);
if (!/^\d+$/.test(portValue) || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT должен быть целым числом от 1 до 65535.');
  process.exit(1);
}

const database = openDatabase();
// Настройки интеграций читаются из окружения при запуске процесса.
const app = createApp(database);
const server = app.listen(port, '127.0.0.1');
server.on('listening', () => {
  console.log(`BookShelf API: http://127.0.0.1:${port}`);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (database.isOpen) database.close();
  console.error(error.code === 'EADDRINUSE'
    ? `Порт ${port} занят. Остановите предыдущий сервер или измените PORT в .env.`
    : `Не удалось запустить сервер: ${error.message}`);
  process.exitCode = 1;
});

function shutdown() {
  server.close((error) => {
    if (database.isOpen) database.close();
    if (error) {
      console.error('Ошибка при остановке сервера.');
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
