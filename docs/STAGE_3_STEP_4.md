# Этап 3, шаг 4 — публикация сайта

Дата: 7 октября 2026 года. Статус: шаг завершён. Сайт опубликован, технические проверки выполнены, владелец подтвердил отображение всех 9 книг после входа.

## Выполнено

- В Olig262/BookShelf опубликован commit c80deb91c9d09fd8e48cf51979b02db79f9ac9a2 с production-сервером, Dockerfile и Compose. Локальная история синхронизирована с GitHub.
- В Dokploy создан проект BookShelf, окружение production и Compose-сервис BookShelf.
- Project ID: m_IiYQ5SKIBMmgpQ0UqoA; environment ID: xjwDvZL_W-dhnRsWHJAMG; compose ID: HMhc6Wsu_PbeTzdcygvU4.
- Фактическое App Name: bookshelf-main-2y61fe.
- Согласованная копия локальной SQLite создана native SQLite backup в backups/stage4/bookshelf.sqlite. В момент копирования локальные API/бот не обнаружены; процессы MCP не останавливались.
- Сводка переноса: 9 книг, reading 4, finished 3, planned 2; прежний владелец ol88@bk.ru.
- Копия базы перенесена на VPS и помещена до первого старта app в volume bookshelf-main-2y61fe_bookshelf-data.
- Права /app/data и базы согласованы с UID/GID 1000. Проверка хеша набора книг и владельца подтвердила совпадение с локальной копией, включая хеш пароля.
- Environment сервиса сохранён через SSH в единственную запись compose этого проекта: APP_ORIGIN=https://kodnovo.ru, BOOKSHELF_IMAGE_TAG=c80deb9, TRUST_PROXY=10.0.1.7/32 и существующий токен чтения. autoDeploy=false.
- Адрес Traefik проверен через docker inspect: 10.0.1.7 в dokploy-network 10.0.1.0/24. При пересоздании Traefik его адрес необходимо проверить снова.
- В Domains добавлен kodnovo.ru → app, порт 3000, путь /, HTTPS и Let's Encrypt. Для Compose это пока сохранённая конфигурация: маршрутизация применяется при deploy.
- В Git не включены рабочая база, копии, токены или пароли.

## Публикация и проверки

Владелец создал и установил GitHub App для BookShelf. После технического сбоя автоматической проверки доступ к панели восстановлен с явного разрешения владельца. В Dokploy сохранён источник Olig262/BookShelf, main, ./docker-compose.yml; Autodeploy выключен.

Preview Compose подтвердил маршрут kodnovo.ru → app:3000, HTTPS с Let's Encrypt и профиль telegram у bot, отключённый по умолчанию. Deploy завершён успешно. Фактический HEAD на VPS: c80deb91c9d09fd8e48cf51979b02db79f9ac9a2.

- Контейнер bookshelf-main-2y61fe-app-1: running, healthy. Образ bookshelf:c80deb9, SHA256 ca091960a3bd7ea749b579fe34b8421720dd55a3ec87b9226fc3bf954bfca2b5.
- Подключён именно bookshelf-main-2y61fe_bookshelf-data → /app/data. Предупреждение Compose о заранее созданном volume не помешало подключению; база повторно не копировалась.
- HTTPS /: 200; проверка сертификата curl: 0 (успешно). HTTP /: 301 → https://kodnovo.ru/.
- Сертификат kodnovo.ru: Let's Encrypt YR2, действителен с 7 октября 2026 до 5 января 2027 года.
- /api/health: {"ok":true}; /api/books без сессии: 401; неизвестный /api/...: JSON NOT_FOUND; /.env: 404.
- После запуска повторно проверена база: 9 книг, finished 3, reading 4, planned 2, email ol88@bk.ru. SHA256 набора книг и аккаунта совпадает с копией: bbd20ec5458aa69a50f8f6997982905fcfc1d38d90be8b3622edf48956283cda.
- Фактический адрес Traefik остаётся 10.0.1.7; в работающем app TRUST_PROXY=10.0.1.7/32, NODE_ENV=production.
- Проверка лимита входа намеренно неверными запросами была отклонена автоматической проверкой из-за риска временной блокировки; запросы не выполнялись. Реальный клиентский IP через Traefik отдельно не проверен. Логика ограничения и доверенного proxy проверялась тестами на шаге 3.
- Бот и удалённый MCP относятся к шагу 5 и здесь не запускались.

## Продолжение этого же шага

Владелец проверил сайт https://kodnovo.ru и подтвердил: «все 9 книг на месте». Пароль в чат не запрашивался. Production-код устанавливает Secure/HttpOnly/SameSite=Lax для cookie; заголовок Set-Cookie успешного входа отдельно не перехватывался. Шаг завершён; дальнейшее развёртывание бота и MCP выполняется отдельно на шаге 5.

Подтверждения интерфейса: artifacts/stage-3-step-4-running.png и artifacts/stage-3-step-4-site.png.

Подготовленная копия на VPS: /root/bookshelf-stage4 (права каталога 700, файлов 600). Она остаётся резервом переноса. Локальная база не удаляется и автоматически с VPS не синхронизируется.
