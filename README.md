# PINAKES (Πίνακες)

Личный библиографический архив и каталог прочитанных и разыскиваемых фолиантов. Назван в честь **«Таблиц» Каллимаха** (др.-греч. *Πίνακες*) — первого систематического библиотечного свода Александрийской библиотеки (III век до н. э.).

Работает одновременно в двух режимах:
- **Telegram Mini App (TMA)** — криптографическая верификация `initData` (`HMAC-SHA256`), управление системной кнопкой `BackButton`, синхронизация темы и нативная тактильная отдача (`HapticFeedback`).
- **Standalone PWA / Web** — устанавливаемое на телефон или ПК приложение с автономной локальной реляционной базой данных.

## Архитектура

Проект построен по слоистой **Clean Architecture**:

- `src/domain/` — чистая доменная модель: статусы хранения (`DESIDERATUM`, `IN_LECTIONE`, `LECTUM`, `RELICTUM`), валидация и каноническая конвертация `ISBN-10 / ISBN-13`, римская нумерация (`TAB. IV`, оценки `I–V`), стандарт ошибок **RFC 7807** (`application/problem+json`).
- `src/infrastructure/` — реляционная БД **LibSQL / SQLite + Drizzle ORM** (`WAL`, внешние ключи, каскадные связи), кэш поисковых запросов, верификация Telegram `initData`, структурированное JSON-логирование и федеративный агрегатор открытых источников с паттерном **Circuit Breaker**:
  1. **FantLab (Лаборатория Фантастики)** — российские издательства (АСТ, Эксмо, Азбука и др.), серии, ISBN и обложки; для русскоязычных запросов выполняется дополнительный прицельный поиск изданий АСТ.
  2. **Издательство АСТ (ast.ru)** — официальный каталог издательства: новинки, серии, обложки, аннотации и ISBN.
  3. **Google Books API** — международный библиографический индекс; для кириллических запросов используется `langRestrict=ru` и дополнительный поиск по `inpublisher:АСТ`.
  4. **Open Books Catalog API** — быстрый поиск русскоязычных и мировых изданий, аннотации и обложки.
  5. **Open Library API** — мировая библиография Internet Archive и обложки высокого разрешения.
  6. **Internet Archive** — оцифрованные книги и открытые текстовые коллекции.
  7. **РГБ (search.rsl.ru)** — каталог Российской государственной библиотеки: поиск по ISBN, издательство, год, объём, серия.
  8. **Crossref ISBN Registry** — академические монографии, научные труды, издательства и DOI/ISBN.
  9. **Gutendex (Project Gutenberg)** — античный, философский и готический корпус классики.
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

## Домен и ключ Google Books API

### Домен
Telegram Mini App требует публичный HTTPS-адрес. Подойдёт как собственный домен, так и бесплатный поддомен.

**Быстрый старт — бесплатный поддомен DuckDNS:**
1. Зайдите на https://www.duckdns.org и войдите через GitHub/Google.
2. Создайте поддомен, например `pinakes` → получите `pinakes.duckdns.org`.
3. В поле IP укажите IP вашего VPS и нажмите `update ip`.
4. Проверьте, что домен резолвится в IP VPS: `nslookup pinakes.duckdns.org`.
5. В `.env` на сервере:
   ```env
   DOMAIN=pinakes.duckdns.org
   TELEGRAM_WEBAPP_URL=https://pinakes.duckdns.org
   ```

**Собственный домен:** зарегистрируйте его у регистратора (Cloudflare, Porkbun, Namecheap, reg.ru, Timeweb и т.п.) и создайте A-запись, указывающую на IP VPS. Caddy сам выпустит сертификат Let's Encrypt после того, как DNS начнёт указывать на сервер, а порты 80/443 будут открыты.

### Ключ Google Books API
Ключ бесплатный, приложение работает и без него, но с ключом выше дневная квота и стабильнее ответы Google Books.

1. Откройте https://console.cloud.google.com и войдите с Google-аккаунтом.
2. Создайте проект (например, `pinakes`).
3. `APIs & Services` → `Library` → найдите **Books API** → `Enable`.
4. `APIs & Services` → `Credentials` → `+ Create credentials` → `API key`.
5. Скопируйте ключ и ограничьте его: в настройках ключа `API restrictions` → `Restrict key` → выберите только **Books API**; при желании `Application restrictions` → `IP addresses` → IP вашего VPS.
6. Добавьте в `.env` на сервере:
   ```env
   GOOGLE_BOOKS_API_KEY=AIza...
   ```
7. Примените изменения:
   ```bash
   docker compose up -d --force-recreate app
   ```
8. Проверка:
   ```bash
   curl "https://www.googleapis.com/books/v1/volumes?q=history&key=AIza..."
   ```
   В ответе должен быть `totalItems`, а не `error`.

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
   > Не запускайте `docker builder prune -af` после каждой сборки — он удаляет кэш слоёв, и следующая сборка снова занимает 7–8 минут. При нехватке места используйте `docker builder prune --filter until=72h` или `docker builder prune --keep-storage=2GB`.
6. Привяжите бота к Mini App (выполнить один раз там же, где лежит `.env`):
   ```bash
   docker compose exec app npm run telegram:setup
   ```
7. Откройте бота в Telegram и нажмите кнопку «Открыть PINAKES».

База данных хранится в `/opt/pinakes/data/pinakes.db` и переживает перезапуски контейнеров.
Для резервной копии достаточно сохранить файл `data/pinakes.db` или выгрузить архив из интерфейса приложения (JSON/CSV).
