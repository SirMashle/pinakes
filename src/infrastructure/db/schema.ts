import { sqliteTable, text, integer, primaryKey, index } from "drizzle-orm/sqlite-core";

export const systemMeta = sqliteTable("system_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const books = sqliteTable(
  "books",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    catalogNumber: integer("catalog_number").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    authorsJson: text("authors_json").notNull(),
    description: text("description"),
    publisher: text("publisher"),
    publishedYear: integer("published_year"),
    language: text("language"),
    pageCount: integer("page_count"),
    currentPage: integer("current_page").notNull().default(0),
    isbn10: text("isbn10"),
    isbn13: text("isbn13"),
    coverUrl: text("cover_url"),
    subjectsJson: text("subjects_json").notNull().default("[]"),
    source: text("source").notNull().default("manual"),
    externalId: text("external_id"),
    status: text("status").notNull().default("DESIDERATUM"),
    rating: integer("rating"),
    personalVerdict: text("personal_verdict"),
    startedAt: text("started_at"),
    finishedAt: text("finished_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_books_owner_status").on(table.ownerId, table.status),
    index("idx_books_owner_isbn13").on(table.ownerId, table.isbn13),
    index("idx_books_owner_catalog").on(table.ownerId, table.catalogNumber),
  ]
);

export const marginalia = sqliteTable(
  "marginalia",
  {
    id: text("id").primaryKey(),
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    type: text("type").notNull().default("QUOTE"),
    content: text("content").notNull(),
    pageNumber: integer("page_number"),
    chapter: text("chapter"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_marginalia_book").on(table.bookId)]
);

export const codices = sqliteTable(
  "codices",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    latinSubtitle: text("latin_subtitle"),
    description: text("description"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_codices_owner").on(table.ownerId)]
);

export const bookCodices = sqliteTable(
  "book_codices",
  {
    bookId: text("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    codexId: text("codex_id")
      .notNull()
      .references(() => codices.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.bookId, table.codexId] })]
);

export const externalSearchCache = sqliteTable("external_search_cache", {
  cacheKey: text("cache_key").primaryKey(),
  payloadJson: text("payload_json").notNull(),
  expiresAt: integer("expires_at").notNull(),
});
