import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { logger } from "@/infrastructure/logger/logger";

let rawClient: Client | null = null;
let dbInstance: LibSQLDatabase<typeof schema> | null = null;
let bootstrapPromise: Promise<void> | null = null;

function resolveDbUrl(): string {
  const configured = process.env.DATABASE_URL?.trim();
  if (configured) return configured;

  const dataDir = path.resolve(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbFile = path.join(dataDir, "pinakes.db").replace(/\\/g, "/");
  return `file:${dbFile}`;
}

export function getDb(): LibSQLDatabase<typeof schema> {
  if (!dbInstance) {
    const url = resolveDbUrl();
    rawClient = createClient({
      url,
      authToken: process.env.DATABASE_AUTH_TOKEN,
    });
    dbInstance = drizzle(rawClient, { schema });
  }
  return dbInstance;
}

export async function ensureDbReady(ownerId = "local:custodian"): Promise<LibSQLDatabase<typeof schema>> {
  const db = getDb();
  if (!bootstrapPromise) {
    bootstrapPromise = bootstrapSchema().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  await bootstrapPromise;
  await seedOwnerIfFresh(ownerId);
  return db;
}

async function bootstrapSchema(): Promise<void> {
  if (!rawClient) getDb();
  const client = rawClient!;

  await client.execute("PRAGMA foreign_keys = ON;");

  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS system_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      catalog_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT,
      authors_json TEXT NOT NULL,
      description TEXT,
      publisher TEXT,
      published_year INTEGER,
      language TEXT,
      page_count INTEGER,
      current_page INTEGER NOT NULL DEFAULT 0,
      isbn10 TEXT,
      isbn13 TEXT,
      cover_url TEXT,
      subjects_json TEXT NOT NULL DEFAULT '[]',
      source TEXT NOT NULL DEFAULT 'manual',
      external_id TEXT,
      status TEXT NOT NULL DEFAULT 'DESIDERATUM',
      rating INTEGER,
      personal_verdict TEXT,
      started_at TEXT,
      finished_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_books_owner_status ON books(owner_id, status);
    CREATE INDEX IF NOT EXISTS idx_books_owner_isbn13 ON books(owner_id, isbn13);
    CREATE INDEX IF NOT EXISTS idx_books_owner_catalog ON books(owner_id, catalog_number);

    CREATE TABLE IF NOT EXISTS marginalia (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'QUOTE',
      content TEXT NOT NULL,
      page_number INTEGER,
      chapter TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_marginalia_book ON marginalia(book_id);

    CREATE TABLE IF NOT EXISTS codices (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      latin_subtitle TEXT,
      description TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_codices_owner ON codices(owner_id);

    CREATE TABLE IF NOT EXISTS book_codices (
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      codex_id TEXT NOT NULL REFERENCES codices(id) ON DELETE CASCADE,
      PRIMARY KEY (book_id, codex_id)
    );

    CREATE TABLE IF NOT EXISTS external_search_cache (
      cache_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);

  logger.info("db", "Pinakes relational schema initialized");
}

async function seedOwnerIfFresh(ownerId: string): Promise<void> {
  if (!rawClient) return;
  const seedKey = `seeded_v1:${ownerId}`;
  const existing = await rawClient.execute({
    sql: "SELECT value FROM system_meta WHERE key = ? LIMIT 1",
    args: [seedKey],
  });

  if (existing.rows.length > 0) {
    return;
  }

  const now = new Date().toISOString();

  await rawClient.execute({
    sql: "INSERT OR IGNORE INTO system_meta (key, value, updated_at) VALUES (?, ?, ?)",
    args: [seedKey, "done", now],
  });

  const codexAntiquitas = crypto.randomUUID();
  const codexGothica = crypto.randomUUID();
  const codexPhilosophia = crypto.randomUUID();

  await rawClient.batch(
    [
      {
        sql: "INSERT INTO codices (id, owner_id, title, latin_subtitle, description, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        args: [
          codexAntiquitas,
          ownerId,
          "Античный канон",
          "ANTIQUITAS CLASSICA",
          "Греческие и римские первоисточники, трагедия, историография",
          now,
        ],
      },
      {
        sql: "INSERT INTO codices (id, owner_id, title, latin_subtitle, description, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        args: [
          codexGothica,
          ownerId,
          "Готика и средневековье",
          "MEDIAEVALIS ET GOTHICA",
          "Монастырские хроники, готическая проза, теологический детектив",
          now,
        ],
      },
      {
        sql: "INSERT INTO codices (id, owner_id, title, latin_subtitle, description, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        args: [
          codexPhilosophia,
          ownerId,
          "Философия и трактаты",
          "PHILOSOPHIA PERENNIS",
          "Метафизика, стоицизм, эстетика и герменевтика",
          now,
        ],
      },
    ],
    "write"
  );

  const bookMarcus = crypto.randomUUID();
  const bookEco = crypto.randomUUID();
  const bookDante = crypto.randomUUID();
  const bookBoethius = crypto.randomUUID();

  await rawClient.batch(
    [
      {
        sql: `INSERT INTO books (
          id, owner_id, catalog_number, title, subtitle, authors_json, description,
          publisher, published_year, language, page_count, current_page, isbn13,
          cover_url, subjects_json, source, status, rating, personal_verdict,
          started_at, finished_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          bookMarcus,
          ownerId,
          1,
          "Наедине с собой. Размышления",
          "Τὰ εἰς ἑαυτόν",
          JSON.stringify(["Марк Аврелий Антонин"]),
          "Личные философские записи римского императора на греческом языке, составленные во время военных походов на Дунае в 170–180 годах.",
          "Наука · Литературные памятники",
          1985,
          "ru",
          248,
          248,
          "9785020126817",
          null,
          JSON.stringify(["Стоицизм", "Античная философия", "Рим"]),
          "manual",
          "LECTUM",
          5,
          "Настольный кодекс внутренней дисциплины. Перечитывать в периоды внешнего хаоса.",
          "2026-01-12T00:00:00.000Z",
          "2026-02-03T00:00:00.000Z",
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO books (
          id, owner_id, catalog_number, title, subtitle, authors_json, description,
          publisher, published_year, language, page_count, current_page, isbn13,
          cover_url, subjects_json, source, status, rating, personal_verdict,
          started_at, finished_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          bookEco,
          ownerId,
          2,
          "Имя розы",
          "Il nome della rosa",
          JSON.stringify(["Умберто Эко"]),
          "Ноябрь 1327 года. Францисканец Вильгельм Баскервильский и новиций Адсон Мелькский прибывают в бенедиктинское аббатство, чья библиотека-лабиринт скрывает последнюю рукопись второй книги «Поэтики» Аристотеля.",
          "Corpus",
          2018,
          "ru",
          672,
          284,
          "9785171061548",
          null,
          JSON.stringify(["Медиевистика", "Семиотика", "Готика"]),
          "manual",
          "IN_LECTIONE",
          null,
          "Безупречная архитектура лабиринта Эдифиция и споров об универсалиях.",
          "2026-12-10T00:00:00.000Z",
          null,
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO books (
          id, owner_id, catalog_number, title, subtitle, authors_json, description,
          publisher, published_year, language, page_count, current_page, isbn13,
          cover_url, subjects_json, source, status, rating, personal_verdict,
          started_at, finished_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          bookDante,
          ownerId,
          3,
          "Божественная комедия",
          "La Divina Commedia (перевод М. Лозинского)",
          JSON.stringify(["Данте Алигьери"]),
          "Монументальная поэтическая сумма средневекового космоса, богословия и античной традиции в ста песнях.",
          "Издательство Академии наук",
          1961,
          "ru",
          784,
          0,
          null,
          null,
          JSON.stringify(["Поэзия", "Средневековье", "Классика"]),
          "manual",
          "DESIDERATUM",
          null,
          null,
          null,
          null,
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO books (
          id, owner_id, catalog_number, title, subtitle, authors_json, description,
          publisher, published_year, language, page_count, current_page, isbn13,
          cover_url, subjects_json, source, status, rating, personal_verdict,
          started_at, finished_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          bookBoethius,
          ownerId,
          4,
          "Утешение философией",
          "De consolatione philosophiae",
          JSON.stringify(["Аниций Манлий Торкват Северин Боэций"]),
          "Трактат в форме прозиметра, написанный последним римлянином в темнице Павии около 524 года в ожидании казни; мост между античностью и средневековой схоластикой.",
          "Наука",
          1990,
          "ru",
          416,
          0,
          "9785020080676",
          null,
          JSON.stringify(["Поздняя античность", "Философия", "Латынь"]),
          "manual",
          "DESIDERATUM",
          null,
          null,
          null,
          null,
          now,
          now,
        ],
      },
      {
        sql: "INSERT INTO book_codices (book_id, codex_id) VALUES (?, ?), (?, ?), (?, ?), (?, ?), (?, ?), (?, ?)",
        args: [
          bookMarcus,
          codexAntiquitas,
          bookMarcus,
          codexPhilosophia,
          bookEco,
          codexGothica,
          bookDante,
          codexGothica,
          bookBoethius,
          codexAntiquitas,
          bookBoethius,
          codexPhilosophia,
        ],
      },
      {
        sql: "INSERT INTO marginalia (id, book_id, owner_id, type, content, page_number, chapter, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?)",
        args: [
          crypto.randomUUID(),
          bookMarcus,
          ownerId,
          "QUOTE",
          "Устрани убеждение, устранится и жалоба «мне повредили»; устрани жалобу «мне повредили» — устранится и самый вред.",
          42,
          "Книга IV, § 7",
          now,
        ].concat([
          crypto.randomUUID(),
          bookEco,
          ownerId,
          "QUOTE",
          "Библиотека рождается, чтобы по мере сил служить истине, а также сбивать с толку служителей лжи.",
          198,
          "День второй · Повечерние",
          now,
        ]),
      },
    ],
    "write"
  );
}
