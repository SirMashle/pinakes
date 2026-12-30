import { normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import { containsCyrillic, decodeHtmlEntities } from "./text";
import type { ExternalBookCandidate } from "./types";

const FANTLAB_API = "https://api.fantlab.ru";
const FANTLAB_IMAGE_BASE = "https://fantlab.ru";
const TARGET_PUBLISHER = "АСТ";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "into", "about", "this", "that",
  "для", "что", "как", "или", "при", "под", "над", "без", "через", "про",
  "его", "она", "они", "оно", "это", "этот", "эта", "эти", "все", "всё",
]);

interface FantLabSearchEdition {
  edition_id: number;
  name?: string;
  autors?: string;
  publisher?: string;
  year?: number | null;
  isbn?: string;
  notes?: string;
  comment?: string;
  series?: string;
}

interface FantLabEditionDetail {
  edition_id: number;
  edition_name?: string;
  image?: string | null;
  image_preview?: string | null;
  isbns?: Array<string | null>;
  description?: string | null;
}

/**
 * Strips FantLab BBCode entity tags (e.g. [autor=186]...[/autor], [pub=33]...[/pub])
 * and HTML markup while keeping the readable text.
 */
export function cleanFantLabText(input?: string | null): string {
  if (!input) return "";
  const stripped = input
    .replace(/\[\/?[a-z]+(?:=[^\]]*)?\]/gi, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isAstPublisher(publisher?: string | null): boolean {
  const cleaned = cleanFantLabText(publisher);
  return /(^|[^\p{L}])АСТ([^\p{L}]|$)/iu.test(cleaned);
}

export function buildFantLabQueries(query: string): {
  main: string;
  publisherTarget: string | null;
} {
  const trimmed = query.trim();
  const alreadyTargetsPublisher = new RegExp(
    `(^|[^\\p{L}])${TARGET_PUBLISHER}([^\\p{L}]|$)`,
    "iu"
  ).test(trimmed);

  if (!containsCyrillic(trimmed) || alreadyTargetsPublisher) {
    return { main: trimmed, publisherTarget: null };
  }
  return {
    main: trimmed,
    publisherTarget: `${TARGET_PUBLISHER} ${trimmed}`,
  };
}

/**
 * FantLab ranks editions mostly by community popularity, so fresh or mass-market
 * АСТ editions may sit far below the first page. Check that targeted results really
 * contain every meaningful query token so we do not add noise (e.g. Платонов vs Платон).
 */
export function matchesQueryTokens(
  query: string,
  fields: { name?: string; autors?: string; publisher?: string; series?: string }
): boolean {
  const tokens = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));

  if (tokens.length === 0) return true;

  const haystack = [fields.name, fields.autors, fields.publisher, fields.series]
    .map((v) => cleanFantLabText(v).toLowerCase())
    .join(" ");

  return tokens.every((token) => {
    const re = new RegExp(
      `(^|[^\\p{L}\\p{N}])${token}($|[^\\p{L}\\p{N}])`,
      "u"
    );
    return re.test(haystack);
  });
}

async function fetchSearchEditions(
  query: string,
  signal: AbortSignal
): Promise<FantLabSearchEdition[]> {
  const url = new URL(`${FANTLAB_API}/search-editions`);
  url.searchParams.set("q", query);
  url.searchParams.set("page", "1");
  url.searchParams.set("onlymatches", "1");

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0 (Bibliographic Catalog)",
    },
  });

  if (!res.ok) {
    throw new Error(`FantLab HTTP ${res.status}`);
  }

  const raw = (await res.json()) as unknown;
  if (!Array.isArray(raw)) return [];

  return (raw as FantLabSearchEdition[]).filter(
    (item) => typeof item?.edition_id === "number" && Boolean(item.name)
  );
}

async function fetchEditionDetail(
  editionId: number,
  signal: AbortSignal
): Promise<FantLabEditionDetail | null> {
  try {
    const res = await fetch(`${FANTLAB_API}/edition/${editionId}`, {
      signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "PinakesArchive/1.0 (Bibliographic Catalog)",
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as FantLabEditionDetail;
  } catch {
    return null;
  }
}

export async function searchFantLab(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const plan = buildFantLabQueries(query);

  const [mainRaw, targetRaw] = await Promise.all([
    fetchSearchEditions(plan.main, signal),
    plan.publisherTarget
      ? fetchSearchEditions(plan.publisherTarget, signal).catch(() => [])
      : Promise.resolve([]),
  ]);

  const mainPool = mainRaw;
  const targetPool = targetRaw.filter(
    (item) =>
      isAstPublisher(item.publisher) && matchesQueryTokens(plan.main, item)
  );

  const mainLimit = Math.min(Math.max(limit, 1), 10);
  const mainPicked = mainPool.slice(0, mainLimit);
  const mainIds = new Set(mainPicked.map((item) => item.edition_id));

  const targetPicked = targetPool
    .filter((item) => !mainIds.has(item.edition_id))
    .slice(0, 4);

  // Put АСТ-targeted editions near the top, while still keeping the two most
  // relevant main-search matches ahead of them.
  const selected: FantLabSearchEdition[] = [
    ...mainPicked.slice(0, 2),
    ...targetPicked,
    ...mainPicked.slice(2),
  ];

  const details = await Promise.all(
    selected.map((item) => fetchEditionDetail(item.edition_id, signal))
  );

  const results: ExternalBookCandidate[] = [];

  selected.forEach((item, index) => {
    const detail = details[index] ?? null;
    const title = cleanFantLabText(item.name) || cleanFantLabText(detail?.edition_name);
    if (!title) return;

    const authorString = cleanFantLabText(item.autors);
    const authors = authorString
      .split(/\s*,\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    const rawIsbns = item.isbn
      ? item.isbn.split(/[,;]/)
      : (detail?.isbns ?? []).filter((v): v is string => Boolean(v));

    const { isbn10, isbn13 } = normalizeIsbnCandidates(rawIsbns);

    const coverPath = detail?.image || detail?.image_preview || null;
    const coverUrl = coverPath
      ? `${FANTLAB_IMAGE_BASE}${coverPath.startsWith("/") ? coverPath : `/${coverPath}`}`
      : null;

    const description =
      cleanFantLabText(detail?.description) ||
      cleanFantLabText(item.comment) ||
      cleanFantLabText(item.notes) ||
      null;

    const year = typeof item.year === "number" && item.year > 0 ? item.year : null;

    results.push({
      fingerprint: `fl:${item.edition_id}`,
      title,
      subtitle: null,
      authors: authors.length > 0 ? authors : ["Неизвестный автор"],
      description,
      publisher: cleanFantLabText(item.publisher) || null,
      publishedYear: year,
      language: "ru",
      pageCount: null,
      isbn10,
      isbn13,
      coverUrl,
      subjects: [],
      source: "fantlab",
      externalId: String(item.edition_id),
      matchedSources: ["fantlab"],
    });
  });

  return results;
}
