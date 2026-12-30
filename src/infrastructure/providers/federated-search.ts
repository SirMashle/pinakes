import { eq } from "drizzle-orm";
import type { BookSource } from "@/domain/entities/book";
import { ensureDbReady } from "@/infrastructure/db/client";
import { externalSearchCache } from "@/infrastructure/db/schema";
import { logger } from "@/infrastructure/logger/logger";
import { CircuitOpenError, executeWithResilience } from "./circuit-breaker";
import { searchAppleBooksCatalog } from "./apple-books";
import { searchAstPublisher } from "./ast";
import { searchCrossrefBooks } from "./crossref";
import { searchFantLab } from "./fantlab";
import { searchGoogleBooks } from "./google-books";
import { searchInternetArchive } from "./internet-archive";
import { searchOpenLibrary } from "./open-library";
import { searchRslByIsbn } from "./rsl";
import { enrichMissingCovers } from "./cover-enrichment";
import { searchGutendex } from "./gutendex";
import type { ExternalBookCandidate, FederatedSearchResult, ProviderDiagnostic } from "./types";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const PROVIDER_PRIORITY: readonly BookSource[] = [
  "fantlab",
  "ast",
  "google_books",
  "apple_books",
  "open_library",
  "rsl",
  "internet_archive",
  "crossref",
  "gutendex",
];

/**
 * Interleaves results from different providers (round-robin for the first few
 * positions of each bucket, then the remainder) so one talkative provider can
 * never bury relevant Russian editions from another source.
 */
export function rankFederatedCandidates(
  candidates: ExternalBookCandidate[],
  upfrontPerProvider = 4,
  providerOrder: readonly BookSource[] = PROVIDER_PRIORITY
): ExternalBookCandidate[] {
  const buckets = new Map<BookSource, ExternalBookCandidate[]>();
  const order: BookSource[] = [...providerOrder];

  for (const src of order) {
    buckets.set(src, []);
  }

  for (const item of candidates) {
    const primary = item.matchedSources[0] ?? item.source;
    let bucket = buckets.get(primary);
    if (!bucket) {
      bucket = [];
      buckets.set(primary, bucket);
      order.push(primary);
    }
    bucket.push(item);
  }

  const ordered: ExternalBookCandidate[] = [];
  const used = new Set<ExternalBookCandidate>();

  for (let round = 0; round < upfrontPerProvider; round++) {
    for (const src of order) {
      const item = buckets.get(src)?.[round];
      if (item && !used.has(item)) {
        ordered.push(item);
        used.add(item);
      }
    }
  }

  for (const src of order) {
    for (const item of buckets.get(src) ?? []) {
      if (!used.has(item)) {
        ordered.push(item);
        used.add(item);
      }
    }
  }

  return ordered;
}

function normalizeKeyText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function deduplicateAndMergeCandidates(candidates: ExternalBookCandidate[]): ExternalBookCandidate[] {
  const byCanonicalKey = new Map<string, ExternalBookCandidate>();

  for (const item of candidates) {
    const titleKey = normalizeKeyText(item.title);
    const authorKey = normalizeKeyText(item.authors[0] ?? "");
    const dedupKey = item.isbn13
      ? `isbn13:${item.isbn13}`
      : `work:${titleKey}::${authorKey}`;

    const existing = byCanonicalKey.get(dedupKey);
    if (!existing) {
      byCanonicalKey.set(dedupKey, {
        ...item,
        matchedSources: [...item.matchedSources],
      });
      continue;
    }

    const mergedSources = Array.from(new Set([...existing.matchedSources, ...item.matchedSources]));

    byCanonicalKey.set(dedupKey, {
      ...existing,
      subtitle: existing.subtitle ?? item.subtitle,
      description:
        (existing.description?.length ?? 0) >= (item.description?.length ?? 0)
          ? existing.description
          : item.description,
      publisher: existing.publisher ?? item.publisher,
      publishedYear: existing.publishedYear ?? item.publishedYear,
      language: existing.language ?? item.language,
      pageCount: existing.pageCount ?? item.pageCount,
      isbn10: existing.isbn10 ?? item.isbn10,
      isbn13: existing.isbn13 ?? item.isbn13,
      coverUrl: existing.coverUrl ?? item.coverUrl,
      subjects: Array.from(new Set([...existing.subjects, ...item.subjects])).slice(0, 6),
      matchedSources: mergedSources,
    });
  }

  return Array.from(byCanonicalKey.values());
}

export async function federatedBookSearch(rawQuery: string, limit = 14): Promise<FederatedSearchResult> {
  const query = rawQuery.trim();
  if (query.length < 2) {
    return { query, cached: false, items: [], diagnostics: [] };
  }

  const cacheKey = `q:v7:${query.toLowerCase()}:l:${limit}`;
  const db = await ensureDbReady();

  try {
    const cachedRow = await db
      .select()
      .from(externalSearchCache)
      .where(eq(externalSearchCache.cacheKey, cacheKey))
      .limit(1);

    if (cachedRow[0] && cachedRow[0].expiresAt > Date.now()) {
      const parsed = JSON.parse(cachedRow[0].payloadJson) as {
        items: ExternalBookCandidate[];
        diagnostics: ProviderDiagnostic[];
      };
      return {
        query,
        cached: true,
        items: parsed.items,
        diagnostics: parsed.diagnostics,
      };
    }
  } catch (err) {
    logger.warn("federated-search", "Cache read skipped", { error: String(err) });
  }

  const providerTasks: Array<{
    provider: BookSource;
    timeoutMs: number;
    run: (signal: AbortSignal) => Promise<ExternalBookCandidate[]>;
  }> = [
    {
      provider: "fantlab",
      timeoutMs: 6500,
      run: (signal) => searchFantLab(query, limit, signal),
    },
    {
      provider: "ast",
      timeoutMs: 6500,
      run: (signal) => searchAstPublisher(query, limit, signal),
    },
    {
      provider: "rsl",
      timeoutMs: 9000,
      run: (signal) => searchRslByIsbn(query, limit, signal),
    },
    {
      provider: "google_books",
      timeoutMs: 4500,
      run: (signal) => searchGoogleBooks(query, limit, signal),
    },
    {
      provider: "apple_books",
      timeoutMs: 4500,
      run: (signal) => searchAppleBooksCatalog(query, limit, signal),
    },
    {
      provider: "open_library",
      timeoutMs: 6000,
      run: (signal) => searchOpenLibrary(query, limit, signal),
    },
    {
      provider: "internet_archive",
      timeoutMs: 6500,
      run: (signal) => searchInternetArchive(query, Math.min(limit, 8), signal),
    },
    {
      provider: "crossref",
      timeoutMs: 5500,
      run: (signal) => searchCrossrefBooks(query, Math.min(limit, 8), signal),
    },
    {
      provider: "gutendex",
      timeoutMs: 4000,
      run: (signal) => searchGutendex(query, Math.min(limit, 6), signal),
    },
  ];

  const diagnostics: ProviderDiagnostic[] = [];
  const collected: ExternalBookCandidate[] = [];

  const settled = await Promise.allSettled(
    providerTasks.map(async (task) => {
      const started = performance.now();
      try {
        const items = await executeWithResilience(task.provider, task.run, {
          timeoutMs: task.timeoutMs,
          retries: 0,
        });
        const latencyMs = Math.round(performance.now() - started);
        diagnostics.push({
          provider: task.provider,
          status: "ok",
          latencyMs,
          count: items.length,
        });
        return items;
      } catch (err) {
        const latencyMs = Math.round(performance.now() - started);
        const isCircuit = err instanceof CircuitOpenError;
        diagnostics.push({
          provider: task.provider,
          status: isCircuit ? "circuit_open" : "error",
          latencyMs,
          count: 0,
          message: err instanceof Error ? err.message : String(err),
        });
        logger.warn("federated-search", `Provider ${task.provider} failed`, {
          latencyMs,
          error: err instanceof Error ? err.message : String(err),
        });
        return [];
      }
    })
  );

  for (const outcome of settled) {
    if (outcome.status === "fulfilled") {
      collected.push(...outcome.value);
    }
  }

  const merged = rankFederatedCandidates(
    deduplicateAndMergeCandidates(collected)
  ).slice(0, limit * 3);

  // Pull missing covers / annotations from the official АСТ catalog and Open Library
  await enrichMissingCovers(merged);

  if (merged.length > 0) {
    try {
      const payloadJson = JSON.stringify({ items: merged, diagnostics });
      await db
        .insert(externalSearchCache)
        .values({
          cacheKey,
          payloadJson,
          expiresAt: Date.now() + CACHE_TTL_MS,
        })
        .onConflictDoUpdate({
          target: externalSearchCache.cacheKey,
          set: {
            payloadJson,
            expiresAt: Date.now() + CACHE_TTL_MS,
          },
        });
    } catch (err) {
      logger.warn("federated-search", "Cache write skipped", { error: String(err) });
    }
  }

  return {
    query,
    cached: false,
    items: merged,
    diagnostics,
  };
}
