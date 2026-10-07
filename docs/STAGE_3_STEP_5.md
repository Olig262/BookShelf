# Этап 3, шаг 5 — Telegram и MCP на VPS

Дата: 7 октября 2026 года. Статус: код подготовлен и локальные проверки выполнены; публикация и реальный обмен ещё выполняются.

## Схема

- Сайт и MCP работают в контейнере app. HTTPS `https://kodnovo.ru/mcp` использует Streamable HTTP через официальный SDK: server 2.3.1, Node-адаптер 2.1.1.
- MCP читает текущую базу через `/api/read` внутри того же контейнера на `127.0.0.1:3000`. Прямой доступ MCP к SQLite не добавляется.
- Три прежних инструмента: `get_library_summary`, `list_books`, `search_books`. Инструментов записи нет.
- MCP включается `MCP_HTTP_ENABLED=1`. `BOOKSHELF_MCP_TOKEN` — отдельный 64-значный hex-токен, отличается от внутреннего `BOOKSHELF_READ_TOKEN`. Пароль сайта и сессия для MCP не используются.
- Запрос без токена получает 401; чужие Origin и Host — 403. Тело ограничено 16 KiB. Токены не записываются в URL, Git и логи.
- Бот использует прежние настройки Telegram, readOnly SQLite и checkpoint в постоянном volume. Включается профилем `COMPOSE_PROFILES=telegram`. На VPS работает один polling-процесс.
- Локальный stdio MCP сохранён для разработки. Codex подключается к VPS по HTTPS; конфигурация будет переключена после проверки endpoint.

## Проверки перед deploy

15 тестов для HTTP/stdio MCP, API чтения, Telegram, авторизации и production Express прошли. `check:server` прошёл. Для тестов использованы отдельные базы и временные локальные HTTP-серверы; рабочая полка не менялась.

## Использование после подключения

- «Сколько книг у меня на полке и сколько прочитано?»
- «Покажи книги, которые я сейчас читаю».
- «Есть ли у меня “Дом на краю леса” и какой у неё статус?»
- «Найди книги по автору».

Telegram: `/summary`, `/books`, `/reading`, `/planned`, `/finished`, `/find название` или «Статус книг».

## Источники

- [MCP HTTP handler](https://ts.sdk.modelcontextprotocol.io/v2/api/@modelcontextprotocol/server/server/createMcpHandler.html).
- [Настройки HTTP MCP в Codex](https://learn.chatgpt.com/docs/extend/mcp?surface=cli).
