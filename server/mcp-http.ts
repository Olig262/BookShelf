import type { RequestHandler } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createBookshelfMcp } from './mcp-tools.ts';
import { validateApiUrl } from './mcp-api.ts';
import { ApiError } from './errors.ts';

export interface McpHttpOptions { token: string; apiUrl: string }

export function mcpHttpRoute(options: McpHttpOptions, readToken: string | undefined, origin: string): RequestHandler {
  if (!/^[a-f0-9]{64}$/.test(options.token) || !readToken || !/^[a-f0-9]{64}$/.test(readToken) || options.token === readToken) {
    throw new Error('HTTP MCP требует отдельный BOOKSHELF_MCP_TOKEN и действующий BOOKSHELF_READ_TOKEN (64 hex-символа).');
  }
  const base = validateApiUrl(options.apiUrl);
  const expectedHash = createHash('sha256').update(options.token).digest();
  const allowedHostname = new URL(origin).hostname;
  const handler = toNodeHandler(createMcpHandler(() => createBookshelfMcp(base, readToken)), {
    maxRequestBodySize: 16 * 1024,
    onerror: () => console.error('Ошибка HTTP-транспорта MCP.'),
  });
  return async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const match = /^Bearer ([a-f0-9]{64})$/.exec(request.get('Authorization') ?? '');
    if (!match || !timingSafeEqual(createHash('sha256').update(match[1]!).digest(), expectedHash)) {
      response.setHeader('WWW-Authenticate', 'Bearer realm="BookShelf MCP"');
      throw new ApiError(401, 'UNAUTHORIZED', 'Нужен действующий токен MCP.');
    }
    // Host проверяем непосредственно: X-Forwarded-Host не расширяет список.
    let hostname: string;
    try { hostname = new URL(`http://${request.get('Host') ?? ''}`).hostname; }
    catch { throw new ApiError(403, 'FORBIDDEN_HOST', 'Host MCP не разрешён.'); }
    if (hostname !== allowedHostname) throw new ApiError(403, 'FORBIDDEN_HOST', 'Host MCP не разрешён.');
    if (request.get('Origin') !== undefined && request.get('Origin') !== origin) {
      throw new ApiError(403, 'FORBIDDEN_ORIGIN', 'Источник MCP не разрешён.');
    }
    // Маршрут монтируется до express.json(): SDK читает ограниченный поток сам.
    await handler(request, response);
  };
}
