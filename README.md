# PINAKES (Πίνακες)

Личный библиографический архив и каталог прочитанных и разыскиваемых фолиантов. Назван в честь **«Таблиц» Каллимаха** (др.-греч. *Πίνακες*) — первого систематического библиотечного свода Александрийской библиотеки (III век до н. э.).

Работает одновременно в двух режимах:
- **Telegram Mini App (TMA)** — криптографическая верификация `initData` (`HMAC-SHA256`), управление системной кнопкой `BackButton`, синхронизация темы и нативная тактильная отдача (`HapticFeedback`).
- **Standalone PWA / Web** — устанавливаемое на телефон или ПК приложение с автономной локальной реляционной базой данных.

## Архитектура

Проект построен по слоистой **Clean Architecture**:

- `src/domain/` — чистая доменная модель: статусы хранения (`DESIDERATUM`, `IN_LECTIONE`, `LECTUM`, `RELICTUM`), валидация и каноническая конвертация `ISBN-10 / ISBN-13`, римская нумерация (`TAB. IV`, оценки `I–V`), стандарт ошибок **RFC 7807** (`application/problem+json`).
- `src/infrastructure/` — реляционная БД **LibSQL / SQLite + Drizzle ORM** (`WAL`, внешние ключи, каскадные связи), кэш поисковых запросов, верификация Telegram `initData`, структурированное JSON-логирование и федеративный агрегатор открытых источников с паттерном **Circuit Breaker**:
  1. **Open Library API** — мировая библиография Internet Archive и обложки высокого разрешения.
  2. **Open Books Catalog API** — быстрый поиск русскоязычных и мировых изданий, аннотации и обложки.
  3. **Crossref ISBN Registry** — академические монографии, научные труды, издательства и DOI/ISBN.
  4. **Google Books API** — международный библиографический индекс.
  5. **Gutendex (Project Gutenberg)** — античный, философский и готический корпус классики.
- `src/application/` — сервисы предметной области, транзакционная дедупликация изданий, управление таблицами-сводами (`Codices`), маргиналиями (`Marginalia` — цитаты и заметки по страницам), экспорт и импорт архива (`JSON` / `CSV`).
- `src/presentation/` — кастомная дизайн-система в эстетике античной эпиграфики и готического скриптория (**Обсидиан** и **Пергамент**) поверх примитивов **Radix UI** (`Dialog`, `Tabs`, `Select`, `DropdownMenu`, `Tooltip`, `Progress`, `Toast`) и **TanStack Query v5**.

## Запуск

```bash
npm install
npm run dev
```

Приложение откроется по адресу `http://localhost:3000`. База данных автоматически инициализируется в `./data/pinakes.db`.

## Проверка типов, тесты и продакшен-сборка

```bash
npm run typecheck
npm test
npm run build
npm start
```

## Деплой на VPS (Docker + Caddy + HTTPS)

В проекте подготовлены `Dockerfile`, `docker-compose.yml`, `Caddyfile` и шаблон `.env.vps.example`.
Caddy автоматически выпускает и продлевает HTTPS-сертификат Let's Encrypt для вашего домена.

1. Направьте A-запись домена (например, `pinakes.example.com`) на IP вашего VPS.
2. Установите Docker и плагин Compose на VPS (Ubuntu/Debian):
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
3. Скопируйте проект на сервер (например, в `/opt/pinakes`).
4. Создайте `.env` из шаблона и заполните `DOMAIN`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBAPP_URL`:
   ```bash
   cp .env.vps.example .env
   nano .env
   ```
5. Откройте порты 80 и 443 в фаерволе и запустите:
   ```bash
   docker compose up -d --build
   ```
6. Привяжите бота к Mini App (выполнить один раз там же, где лежит `.env`):
   ```bash
   npm run telegram:setup
   ```
7. Откройте бота в Telegram и нажмите кнопку «Открыть PINAKES».

База данных хранится в `/opt/pinakes/data/pinakes.db` и переживает перезапуски контейнеров.
Для резервной копии достаточно сохранить файл `data/pinakes.db` или выгрузить архив из интерфейса приложения (JSON/CSV).
