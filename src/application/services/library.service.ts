import crypto from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type {
  BookEntity,
  BookSource,
  CodexEntity,
  LibrarySummary,
  MarginaliaEntity,
  MarginaliaType,
  ReadingStatus,
} from "@/domain/entities/book";
import { ConflictError, NotFoundError, ValidationDomainError } from "@/domain/errors/problem-details";
import { normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import { ensureDbReady } from "@/infrastructure/db/client";
import { bookCodices, books, codices, marginalia } from "@/infrastructure/db/schema";
import type {
  CreateBookInput,
  CreateCodexInput,
  CreateMarginaliaInput,
  ImportArchiveInput,
  UpdateBookInput,
} from "@/application/schemas/book.schema";

export type LibrarySortField =
  | "updated_desc"
  | "catalog_desc"
  | "catalog_asc"
  | "title_asc"
  | "year_desc"
  | "rating_desc";

export interface LibraryFilterParams {
  status?: ReadingStatus | "ALL";
  codexId?: string;
  search?: string;
  sort?: LibrarySortField;
}

function safeJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapRowToEntity(
  row: typeof books.$inferSelect,
  codexIds: string[],
  marginaliaCount: number
): BookEntity {
  return {
    id: row.id,
    ownerId: row.ownerId,
    catalogNumber: row.catalogNumber,
    title: row.title,
    subtitle: row.subtitle,
    authors: safeJsonArray(row.authorsJson),
    description: row.description,
    publisher: row.publisher,
    publishedYear: row.publishedYear,
    language: row.language,
    pageCount: row.pageCount,
    currentPage: row.currentPage,
    isbn10: row.isbn10,
    isbn13: row.isbn13,
    coverUrl: row.coverUrl,
    subjects: safeJsonArray(row.subjectsJson),
    source: row.source as BookSource,
    externalId: row.externalId,
    status: row.status as ReadingStatus,
    rating: row.rating,
    personalVerdict: row.personalVerdict,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    codexIds,
    marginaliaCount,
  };
}

export async function listLibrary(
  ownerId: string,
  params: LibraryFilterParams = {}
): Promise<{
  books: BookEntity[];
  codices: CodexEntity[];
  summary: LibrarySummary;
}> {
  const db = await ensureDbReady(ownerId);

  const [allRows, codexRows, joinRows, marginaliaCounts] = await Promise.all([
    db.select().from(books).where(eq(books.ownerId, ownerId)),
    db.select().from(codices).where(eq(codices.ownerId, ownerId)),
    db
      .select({ bookId: bookCodices.bookId, codexId: bookCodices.codexId })
      .from(bookCodices)
      .innerJoin(books, eq(bookCodices.bookId, books.id))
      .where(eq(books.ownerId, ownerId)),
    db
      .select({
        bookId: marginalia.bookId,
        count: sql<number>`count(*)`,
      })
      .from(marginalia)
      .where(eq(marginalia.ownerId, ownerId))
      .groupBy(marginalia.bookId),
  ]);

  const codicesByBook = new Map<string, string[]>();
  const booksPerCodex = new Map<string, number>();

  for (const j of joinRows) {
    const arr = codicesByBook.get(j.bookId) ?? [];
    arr.push(j.codexId);
    codicesByBook.set(j.bookId, arr);
    booksPerCodex.set(j.codexId, (booksPerCodex.get(j.codexId) ?? 0) + 1);
  }

  const mCountMap = new Map<string, number>();
  let totalMarginalia = 0;
  for (const m of marginaliaCounts) {
    const c = Number(m.count);
    mCountMap.set(m.bookId, c);
    totalMarginalia += c;
  }

  const allEntities = allRows.map((row) =>
    mapRowToEntity(row, codicesByBook.get(row.id) ?? [], mCountMap.get(row.id) ?? 0)
  );

  // Compute archive-wide summary across all owner books
  const byStatus: Record<ReadingStatus, number> = {
    DESIDERATUM: 0,
    IN_LECTIONE: 0,
    LECTUM: 0,
    RELICTUM: 0,
  };
  let totalPagesRead = 0;
  let ratingSum = 0;
  let ratedCount = 0;

  for (const b of allEntities) {
    byStatus[b.status] = (byStatus[b.status] ?? 0) + 1;
    if (b.status === "LECTUM") {
      totalPagesRead += b.pageCount ?? b.currentPage ?? 0;
    } else {
      totalPagesRead += b.currentPage ?? 0;
    }
    if (typeof b.rating === "number" && b.rating >= 1) {
      ratingSum += b.rating;
      ratedCount += 1;
    }
  }

  const summary: LibrarySummary = {
    total: allEntities.length,
    byStatus,
    totalPagesRead,
    totalMarginalia,
    averageRating: ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(2)) : null,
  };

  // Apply filters
  let filtered = allEntities;

  if (params.status && params.status !== "ALL") {
    filtered = filtered.filter((b) => b.status === params.status);
  }

  if (params.codexId) {
    filtered = filtered.filter((b) => b.codexIds.includes(params.codexId!));
  }

  if (params.search && params.search.trim().length > 0) {
    const q = params.search.trim().toLowerCase();
    filtered = filtered.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        (b.subtitle?.toLowerCase().includes(q) ?? false) ||
        b.authors.some((a) => a.toLowerCase().includes(q)) ||
        (b.isbn13?.includes(q) ?? false) ||
        (b.isbn10?.toLowerCase().includes(q) ?? false) ||
        (b.publisher?.toLowerCase().includes(q) ?? false) ||
        b.subjects.some((s) => s.toLowerCase().includes(q))
    );
  }

  const sort = params.sort ?? "updated_desc";
  filtered.sort((a, b) => {
    switch (sort) {
      case "catalog_asc":
        return a.catalogNumber - b.catalogNumber;
      case "catalog_desc":
        return b.catalogNumber - a.catalogNumber;
      case "title_asc":
        return a.title.localeCompare(b.title, "ru");
      case "year_desc":
        return (b.publishedYear ?? -1) - (a.publishedYear ?? -1);
      case "rating_desc":
        return (b.rating ?? -1) - (a.rating ?? -1);
      case "updated_desc":
      default:
        return b.updatedAt.localeCompare(a.updatedAt);
    }
  });

  const mappedCodices: CodexEntity[] = codexRows.map((c) => ({
    id: c.id,
    ownerId: c.ownerId,
    title: c.title,
    latinSubtitle: c.latinSubtitle,
    description: c.description,
    bookCount: booksPerCodex.get(c.id) ?? 0,
    createdAt: c.createdAt,
  }));

  return {
    books: filtered,
    codices: mappedCodices,
    summary,
  };
}

export async function getBookWithMarginalia(
  ownerId: string,
  bookId: string
): Promise<{ book: BookEntity; marginalia: MarginaliaEntity[] }> {
  const db = await ensureDbReady(ownerId);

  const row = await db
    .select()
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.ownerId, ownerId)))
    .limit(1);

  if (!row[0]) {
    throw new NotFoundError(`Фолиант с идентификатором ${bookId} отсутствует в архиве`);
  }

  const [codexLinks, notes] = await Promise.all([
    db.select().from(bookCodices).where(eq(bookCodices.bookId, bookId)),
    db
      .select()
      .from(marginalia)
      .where(and(eq(marginalia.bookId, bookId), eq(marginalia.ownerId, ownerId)))
      .orderBy(desc(marginalia.createdAt)),
  ]);

  const mappedNotes: MarginaliaEntity[] = notes.map((n) => ({
    id: n.id,
    bookId: n.bookId,
    type: n.type as MarginaliaType,
    content: n.content,
    pageNumber: n.pageNumber,
    chapter: n.chapter,
    createdAt: n.createdAt,
  }));

  return {
    book: mapRowToEntity(
      row[0],
      codexLinks.map((l) => l.codexId),
      mappedNotes.length
    ),
    marginalia: mappedNotes,
  };
}

export async function addBookToLibrary(ownerId: string, input: CreateBookInput): Promise<BookEntity> {
  const db = await ensureDbReady(ownerId);
  const { isbn10, isbn13 } = normalizeIsbnCandidates([input.isbn13, input.isbn10]);

  if (isbn13) {
    const dup = await db
      .select({ id: books.id, title: books.title })
      .from(books)
      .where(and(eq(books.ownerId, ownerId), eq(books.isbn13, isbn13)))
      .limit(1);

    if (dup[0]) {
      throw new ConflictError(`Издание с ISBN ${isbn13} («${dup[0].title}») уже числится в вашем каталоге`);
    }
  }

  if (input.externalId && input.source !== "manual") {
    const dupExt = await db
      .select({ id: books.id, title: books.title })
      .from(books)
      .where(
        and(
          eq(books.ownerId, ownerId),
          eq(books.source, input.source),
          eq(books.externalId, input.externalId)
        )
      )
      .limit(1);

    if (dupExt[0]) {
      throw new ConflictError(`Фолиант «${dupExt[0].title}» уже занесён в архив`);
    }
  }

  const maxRow = await db
    .select({ maxCat: sql<number>`coalesce(max(${books.catalogNumber}), 0)` })
    .from(books)
    .where(eq(books.ownerId, ownerId));

  const nextCatalogNumber = Number(maxRow[0]?.maxCat ?? 0) + 1;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  const pageCount = input.pageCount ?? null;
  let currentPage = input.currentPage ?? 0;
  if (input.status === "LECTUM" && pageCount && currentPage === 0) {
    currentPage = pageCount;
  }
  if (pageCount && currentPage > pageCount) {
    currentPage = pageCount;
  }

  const startedAt = input.status === "IN_LECTIONE" || input.status === "LECTUM" ? now : null;
  const finishedAt = input.status === "LECTUM" ? now : null;

  const newRow: typeof books.$inferInsert = {
    id,
    ownerId,
    catalogNumber: nextCatalogNumber,
    title: input.title,
    subtitle: input.subtitle ?? null,
    authorsJson: JSON.stringify(input.authors),
    description: input.description ?? null,
    publisher: input.publisher ?? null,
    publishedYear: input.publishedYear ?? null,
    language: input.language ?? null,
    pageCount,
    currentPage,
    isbn10: isbn10 ?? (input.isbn10?.trim() || null),
    isbn13: isbn13 ?? (input.isbn13?.trim() || null),
    coverUrl: input.coverUrl ?? null,
    subjectsJson: JSON.stringify(input.subjects ?? []),
    source: input.source,
    externalId: input.externalId ?? null,
    status: input.status,
    rating: input.rating ?? null,
    personalVerdict: input.personalVerdict ?? null,
    startedAt,
    finishedAt,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(books).values(newRow);

  const validCodexIds: string[] = [];
  if (input.codexIds && input.codexIds.length > 0) {
    const ownedCodices = await db
      .select({ id: codices.id })
      .from(codices)
      .where(and(eq(codices.ownerId, ownerId), inArray(codices.id, input.codexIds)));

    for (const c of ownedCodices) {
      validCodexIds.push(c.id);
    }

    if (validCodexIds.length > 0) {
      await db
        .insert(bookCodices)
        .values(validCodexIds.map((codexId) => ({ bookId: id, codexId })));
    }
  }

  return mapRowToEntity(newRow as typeof books.$inferSelect, validCodexIds, 0);
}

export async function updateBook(
  ownerId: string,
  bookId: string,
  input: UpdateBookInput
): Promise<BookEntity> {
  const db = await ensureDbReady(ownerId);

  const existingRows = await db
    .select()
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.ownerId, ownerId)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new NotFoundError(`Фолиант ${bookId} не найден`);
  }

  const now = new Date().toISOString();
  const nextStatus = (input.status ?? existing.status) as ReadingStatus;
  const nextPageCount = input.pageCount !== undefined ? input.pageCount : existing.pageCount;

  let nextCurrentPage = input.currentPage !== undefined ? input.currentPage : existing.currentPage;
  if (nextStatus === "LECTUM" && nextPageCount && input.currentPage === undefined) {
    nextCurrentPage = nextPageCount;
  }
  if (nextPageCount && nextCurrentPage > nextPageCount) {
    throw new ValidationDomainError(
      `Текущая страница (${nextCurrentPage}) превышает объём фолианта (${nextPageCount} стр.)`
    );
  }

  let startedAt = existing.startedAt;
  let finishedAt = existing.finishedAt;

  if (nextStatus === "IN_LECTIONE" && !startedAt) {
    startedAt = now;
  }
  if (nextStatus === "LECTUM") {
    if (!startedAt) startedAt = now;
    if (!finishedAt) finishedAt = now;
  } else if (existing.status === "LECTUM") {
    finishedAt = null;
  }

  const patch: Partial<typeof books.$inferInsert> = {
    updatedAt: now,
    status: nextStatus,
    pageCount: nextPageCount,
    currentPage: nextCurrentPage,
    startedAt,
    finishedAt,
  };

  if (input.title !== undefined) patch.title = input.title;
  if (input.subtitle !== undefined) patch.subtitle = input.subtitle;
  if (input.authors !== undefined) patch.authorsJson = JSON.stringify(input.authors);
  if (input.description !== undefined) patch.description = input.description;
  if (input.publisher !== undefined) patch.publisher = input.publisher;
  if (input.publishedYear !== undefined) patch.publishedYear = input.publishedYear;
  if (input.isbn13 !== undefined) patch.isbn13 = input.isbn13;
  if (input.coverUrl !== undefined) patch.coverUrl = input.coverUrl;
  if (input.rating !== undefined) patch.rating = input.rating;
  if (input.personalVerdict !== undefined) patch.personalVerdict = input.personalVerdict;

  await db
    .update(books)
    .set(patch)
    .where(and(eq(books.id, bookId), eq(books.ownerId, ownerId)));

  if (input.codexIds !== undefined) {
    await db.delete(bookCodices).where(eq(bookCodices.bookId, bookId));
    if (input.codexIds.length > 0) {
      const owned = await db
        .select({ id: codices.id })
        .from(codices)
        .where(and(eq(codices.ownerId, ownerId), inArray(codices.id, input.codexIds)));
      if (owned.length > 0) {
        await db
          .insert(bookCodices)
          .values(owned.map((c) => ({ bookId, codexId: c.id })));
      }
    }
  }

  const refreshed = await getBookWithMarginalia(ownerId, bookId);
  return refreshed.book;
}

export async function deleteBook(ownerId: string, bookId: string): Promise<void> {
  const db = await ensureDbReady(ownerId);
  const existing = await db
    .select({ id: books.id })
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.ownerId, ownerId)))
    .limit(1);

  if (!existing[0]) {
    throw new NotFoundError("Фолиант уже удалён или не числится в каталоге");
  }

  await db.delete(books).where(and(eq(books.id, bookId), eq(books.ownerId, ownerId)));
}

export async function addMarginalia(
  ownerId: string,
  bookId: string,
  input: CreateMarginaliaInput
): Promise<MarginaliaEntity> {
  const db = await ensureDbReady(ownerId);
  const bookRow = await db
    .select({ id: books.id })
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.ownerId, ownerId)))
    .limit(1);

  if (!bookRow[0]) {
    throw new NotFoundError("Фолиант не найден для внесения маргиналии");
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.insert(marginalia).values({
    id,
    bookId,
    ownerId,
    type: input.type,
    content: input.content,
    pageNumber: input.pageNumber ?? null,
    chapter: input.chapter ?? null,
    createdAt: now,
  });

  await db
    .update(books)
    .set({ updatedAt: now })
    .where(and(eq(books.id, bookId), eq(books.ownerId, ownerId)));

  return {
    id,
    bookId,
    type: input.type,
    content: input.content,
    pageNumber: input.pageNumber ?? null,
    chapter: input.chapter ?? null,
    createdAt: now,
  };
}

export async function deleteMarginalia(
  ownerId: string,
  bookId: string,
  marginaliaId: string
): Promise<void> {
  const db = await ensureDbReady(ownerId);
  await db
    .delete(marginalia)
    .where(
      and(
        eq(marginalia.id, marginaliaId),
        eq(marginalia.bookId, bookId),
        eq(marginalia.ownerId, ownerId)
      )
    );
}

export async function createCodex(ownerId: string, input: CreateCodexInput): Promise<CodexEntity> {
  const db = await ensureDbReady(ownerId);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.insert(codices).values({
    id,
    ownerId,
    title: input.title,
    latinSubtitle: input.latinSubtitle ?? null,
    description: input.description ?? null,
    createdAt: now,
  });

  return {
    id,
    ownerId,
    title: input.title,
    latinSubtitle: input.latinSubtitle ?? null,
    description: input.description ?? null,
    bookCount: 0,
    createdAt: now,
  };
}

export async function deleteCodex(ownerId: string, codexId: string): Promise<void> {
  const db = await ensureDbReady(ownerId);
  await db
    .delete(codices)
    .where(and(eq(codices.id, codexId), eq(codices.ownerId, ownerId)));
}

export async function exportLibraryArchive(ownerId: string) {
  const db = await ensureDbReady(ownerId);
  const { books: allBooks, codices: allCodices, summary } = await listLibrary(ownerId, {
    sort: "catalog_asc",
  });
  const allNotes = await db.select().from(marginalia).where(eq(marginalia.ownerId, ownerId));

  const notesByBook = new Map<string, MarginaliaEntity[]>();
  for (const n of allNotes) {
    const arr = notesByBook.get(n.bookId) ?? [];
    arr.push({
      id: n.id,
      bookId: n.bookId,
      type: n.type as MarginaliaType,
      content: n.content,
      pageNumber: n.pageNumber,
      chapter: n.chapter,
      createdAt: n.createdAt,
    });
    notesByBook.set(n.bookId, arr);
  }

  return {
    archive: "PINAKES",
    version: "1.0",
    exportedAt: new Date().toISOString(),
    summary,
    codices: allCodices,
    books: allBooks.map((b) => ({
      ...b,
      marginalia: notesByBook.get(b.id) ?? [],
    })),
  };
}

export function serializeLibraryToCsv(booksList: BookEntity[]): string {
  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return "";
    const str = String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    "CatalogNumber",
    "Status",
    "Title",
    "Subtitle",
    "Authors",
    "PublishedYear",
    "Publisher",
    "ISBN13",
    "PageCount",
    "CurrentPage",
    "Rating",
    "PersonalVerdict",
  ];

  const lines = [headers.join(",")];
  for (const b of booksList) {
    lines.push(
      [
        b.catalogNumber,
        b.status,
        b.title,
        b.subtitle,
        b.authors.join("; "),
        b.publishedYear,
        b.publisher,
        b.isbn13,
        b.pageCount,
        b.currentPage,
        b.rating,
        b.personalVerdict,
      ]
        .map(escapeCsv)
        .join(",")
    );
  }
  return "\uFEFF" + lines.join("\n");
}

export async function importLibraryArchive(
  ownerId: string,
  payload: ImportArchiveInput
): Promise<{ imported: number; skipped: number }> {
  let imported = 0;
  let skipped = 0;

  if (payload.codices) {
    const existing = await listLibrary(ownerId);
    const existingTitles = new Set(existing.codices.map((c) => c.title.toLowerCase()));
    for (const c of payload.codices) {
      if (!existingTitles.has(c.title.toLowerCase())) {
        await createCodex(ownerId, c);
        existingTitles.add(c.title.toLowerCase());
      }
    }
  }

  for (const item of payload.books) {
    try {
      const created = await addBookToLibrary(ownerId, item);
      if (item.marginalia && item.marginalia.length > 0) {
        for (const note of item.marginalia) {
          await addMarginalia(ownerId, created.id, note);
        }
      }
      imported += 1;
    } catch (err) {
      if (err instanceof ConflictError) {
        skipped += 1;
      } else {
        throw err;
      }
    }
  }

  return { imported, skipped };
}
