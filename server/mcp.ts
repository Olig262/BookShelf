import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { localEnv } from './env-file.ts';
import { validateApiUrl } from './mcp-api.ts';
import { createBookshelfMcp } from './mcp-tools.ts';

async function main() {
  const settings = localEnv();
  const base = validateApiUrl(process.env.BOOKSHELF_API_URL ?? settings.BOOKSHELF_API_URL ?? 'http://127.0.0.1:3000');
  const token = process.env.BOOKSHELF_READ_TOKEN ?? settings.BOOKSHELF_READ_TOKEN;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new Error('Задайте BOOKSHELF_READ_TOKEN в локальном .env или окружении MCP.');
  const server = createBookshelfMcp(base, token);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('BookShelf MCP готов: три инструмента только для чтения.');
  const close = () => { void server.close(); };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}

main().catch(() => {
  console.error('Не удалось запустить BookShelf MCP. Проверьте адрес API, токен чтения и установленные зависимости.');
  process.exitCode = 1;
});
