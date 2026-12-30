import { cleanIsbn, isValidIsbn10, isValidIsbn13, normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import { decodeHtmlEntities, stripHtmlToText } from "./text";
import type { ExternalBookCandidate } from "./types";

const AST_BASE = "https://ast.ru";
const AST_PUBLISHER = "Издательство АСТ";

const AST_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.6",
};

export interface AstBookPageParsed {
  title: string;
  authors: string[];
  isbn10: string | null;
  isbn13: string | null;
  coverUrl: string | null;
  description: string | null;
  pageCount: number | null;
  series: string | null;
  externalId: string | null;
}

interface AstProductLd {
  "@type"?: string;
  name?: string;
  gtin13?: string;
  productID?: string;
  image?: string;
  sku?: string;
}

const AST_STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "into", "about", "this", "that",
  "для", "что", "как", "или", "при", "под", "над", "без", "через", "про",
  "его", "она", "они", "оно", "это", "этот", "эта", "эти", "все", "всё",
]);

function queryTokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 3 && !AST_STOP_WORDS.has(token));
}

function matchesAllTokens(
  tokens: string[],
  title: string,
  authors: string[],
  series: string | null
): boolean {
  if (tokens.length === 0) return true;
  const haystack = [title, ...authors, series ?? ""].join(" ").toLowerCase();
  return tokens.every((token) => {
    const re = new RegExp(
      `(^|[^\\p{L}\\p{N}])${token}($|[^\\p{L}\\p{N}])`,
      "u"
    );
    return re.test(haystack);
  });
}

function extractProductJsonLd(html: string): AstProductLd | null {
  const ldRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(ldRe)) {
    const raw = match[1];
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw.trim()) as AstProductLd;
      if (parsed && parsed["@type"] === "Product") {
        return parsed;
      }
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parses a single ast.ru book page (official АСТ publisher catalog).
 */
export function parseAstBookPage(html: string, sourceLink?: string): AstBookPageParsed | null {
  const product = extractProductJsonLd(html);

  const titleTag = decodeHtmlEntities(
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""
  )
    .replace(/\s+/g, " ")
    .trim();

  let title = typeof product?.name === "string" ? product.name.trim() : "";
  let authors: string[] = [];
  let series: string | null = null;

  const titleMatch = titleTag.match(
    /^«([^»]+)»\s*(.*?)\s*-\s*описание книги(?:\s*\|\s*(.*?))?(?:\s*\|\s*Издательство АСТ)?\s*$/i
  );
  if (titleMatch) {
    if (!title && titleMatch[1]) {
      title = titleMatch[1].trim();
    }
    const rawAuthors = titleMatch[2]?.trim() ?? "";
    authors = rawAuthors
      .split(/\s*,\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const rawSeries = titleMatch[3]?.trim() ?? "";
    if (rawSeries && !/^Издательство АСТ$/i.test(rawSeries)) {
      series = rawSeries;
    }
  }

  if (!title) return null;

  const clean = decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const rawIsbnCandidates: Array<string | null | undefined> = [];
  if (typeof product?.gtin13 === "string" && /^\d{13}$/.test(product.gtin13)) {
    rawIsbnCandidates.push(product.gtin13);
  }
  if (typeof product?.productID === "string") {
    rawIsbnCandidates.push(product.productID.replace(/^isbn:/i, ""));
  }
  const textIsbn = clean.match(/ISBN\s*([\d-]{10,20})/i)?.[1];
  if (textIsbn) rawIsbnCandidates.push(textIsbn);
  const { isbn10, isbn13 } = normalizeIsbnCandidates(rawIsbnCandidates);

  const pageCountMatch = clean.match(/Страниц:\s*(\d{1,5})/i);
  const pageCount = pageCountMatch?.[1] ? Number(pageCountMatch[1]) : null;

  if (!series) {
    const seriesMatch = clean.match(
      /Серия:\s*(.{1,140}?)\s+(?:О книге|Отзывы|Характеристики|Аннотация|Описание|Прочитать)/i
    );
    if (seriesMatch?.[1]) series = seriesMatch[1].trim();
  }

  let description: string | null = null;
  const isbnIdx = clean.search(/ISBN\s*[\d-]{10,20}/i);
  const searchFrom = isbnIdx >= 0 ? isbnIdx : 0;
  const annotationIdx = clean.indexOf("Аннотация", searchFrom);
  if (annotationIdx >= 0) {
    let raw = clean.slice(annotationIdx + "Аннотация".length).trim();
    const cutMarkers = [
      "Читать далее",
      "Показать полностью",
      "Характеристики",
      "Отзывы",
      "Где купить",
      "Вам может понравиться",
      "Похожие книги",
      "С этим товаром",
      "Свернуть",
    ];
    for (const marker of cutMarkers) {
      const idx = raw.indexOf(marker);
      if (idx > 120) raw = raw.slice(0, idx);
    }
    raw = raw.trim();
    if (raw.length > 20) description = raw.slice(0, 2000);
  }

  if (!description) {
    const ogDescription = html.match(
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i
    )?.[1];
    description = stripHtmlToText(ogDescription, 1200);
  }

  let coverUrl: string | null = typeof product?.image === "string" ? product.image : null;
  if (!coverUrl) {
    coverUrl =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
      null;
  }

  let externalId: string | null = typeof product?.sku === "string" ? product.sku : null;
  if (!externalId && sourceLink) {
    const idMatch = sourceLink.match(/-(\d+)\/?$/);
    if (idMatch?.[1]) externalId = idMatch[1];
  }

  return {
    title,
    authors,
    isbn10,
    isbn13,
    coverUrl,
    description,
    pageCount: pageCount && pageCount > 0 && pageCount < 50000 ? pageCount : null,
    series,
    externalId,
  };
}

export async function searchAstPublisher(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const trimmed = query.trim();

  // ast.ru site search does not index ISBNs — skip ISBN-only lookups to save time
  const cleanedIsbn = cleanIsbn(trimmed);
  if (isValidIsbn13(cleanedIsbn) || isValidIsbn10(cleanedIsbn)) {
    return [];
  }

  const searchUrl = new URL(`${AST_BASE}/search/`);
  searchUrl.searchParams.set("q", trimmed);

  const res = await fetch(searchUrl.toString(), {
    signal,
    headers: { ...AST_HEADERS, Accept: "text/html,application/xhtml+xml" },
  });

  if (!res.ok) {
    throw new Error(`AST HTTP ${res.status}`);
  }

  const html = await res.text();
  const bookLinks = [
    ...new Set(html.match(/\/book\/[a-z0-9-]+-\d+/gi) ?? []),
  ]
    .map((link) => link.replace(new RegExp(`^${escapeRegExp(AST_BASE)}`, "i"), ""))
    .slice(0, Math.min(Math.max(limit, 1), 5));

  if (bookLinks.length === 0) return [];

  const parsedPages = await Promise.all(
    bookLinks.map(async (link) => {
      try {
        const pageRes = await fetch(`${AST_BASE}${link}/`, {
          signal,
          headers: { ...AST_HEADERS, Accept: "text/html,application/xhtml+xml" },
        });
        if (!pageRes.ok) return null;
        return parseAstBookPage(await pageRes.text(), link);
      } catch {
        return null;
      }
    })
  );

  const results: ExternalBookCandidate[] = [];
  const seenIds = new Set<string>();
  const tokens = queryTokens(trimmed);

  for (let i = 0; i < parsedPages.length; i++) {
    const parsed = parsedPages[i];
    const link = bookLinks[i];
    if (!parsed) continue;
    if (!matchesAllTokens(tokens, parsed.title, parsed.authors, parsed.series)) continue;

    const dedupeKey = parsed.isbn13 ?? parsed.externalId ?? parsed.title;
    if (seenIds.has(dedupeKey)) continue;
    seenIds.add(dedupeKey);

    results.push({
      fingerprint: `ast:${parsed.externalId ?? parsed.isbn13 ?? parsed.title}`,
      title: parsed.title,
      subtitle: null,
      authors: parsed.authors.length > 0 ? parsed.authors : ["Неизвестный автор"],
      description: parsed.description,
      publisher: AST_PUBLISHER,
      publishedYear: null,
      language: "ru",
      pageCount: parsed.pageCount,
      isbn10: parsed.isbn10,
      isbn13: parsed.isbn13,
      coverUrl: parsed.coverUrl,
      subjects: parsed.series ? [`Серия: ${parsed.series}`] : [],
      source: "ast",
      externalId: parsed.externalId ?? link ?? parsed.title,
      matchedSources: ["ast"],
    });
  }

  return results;
}
