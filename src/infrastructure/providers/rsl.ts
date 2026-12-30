import {
  cleanIsbn,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbnCandidates,
} from "@/domain/value-objects/isbn";
import { decodeHtmlEntities } from "./text";
import type { ExternalBookCandidate } from "./types";

const RSL_SEARCH_PAGE = "https://search.rsl.ru/ru/search";
const RSL_AJAX_SEARCH = "https://search.rsl.ru/site/ajax-search?language=ru";
const RSL_BASE = "https://search.rsl.ru";
const SESSION_TTL_MS = 10 * 60 * 1000;

const RSL_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

interface RslSession {
  cookies: string;
  csrf: string;
  fetchedAt: number;
}

export interface RslRecordParsed {
  id: string | null;
  title: string;
  subtitle: string | null;
  authors: string[];
  isbn10: string | null;
  isbn13: string | null;
  publisher: string | null;
  publishedYear: number | null;
  pageCount: number | null;
  series: string | null;
  coverUrl: string | null;
}

let cachedSession: RslSession | null = null;

function stripRslTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\u00a0/g, " ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseTitleAndSubtitle(raw: string): { title: string; subtitle: string | null } {
  let cleaned = raw
    .replace(/\s*:\s*\[\d+\+\]/g, "")
    .replace(/\s*\[\d+\+\]\s*$/, "")
    .trim();

  const separator = cleaned.indexOf(" : ");
  if (separator > 0) {
    const title = cleaned.slice(0, separator).trim();
    const subtitle = cleaned.slice(separator + 3).trim();
    if (title) {
      return { title, subtitle: subtitle || null };
    }
  }
  return { title: cleaned, subtitle: null };
}

/**
 * Parses the HTML fragment returned in the `content` field of RSL's
 * /site/ajax-search JSON response.
 */
export function parseRslSearchHtml(html: string): RslRecordParsed[] {
  const chunks = html.split('class="search-item p10"').slice(1);
  const records: RslRecordParsed[] = [];

  for (const chunk of chunks) {
    const mainHtml = chunk.match(/js-item-maininfo[^>]*>([\s\S]*?)<\/span>/i)?.[1];
    if (!mainHtml) continue;

    const mainText = stripRslTags(mainHtml);
    if (!mainText) continue;

    const id = chunk.match(/data-id="([^"]+)"/)?.[1] ?? null;
    const authorHtml = chunk.match(/js-item-authorinfo[^>]*>([\s\S]*?)<\/b>/i)?.[1] ?? "";
    const authors = stripRslTags(authorHtml)
      .replace(/\s*\([^)]*\)/g, "")
      .replace(/\.+$/g, "")
      .split(/\s*,\s*/)
      .map((a) => a.trim())
      .filter(Boolean);

    const titlePart = mainText.split(/\s+\/\s+/)[0] ?? mainText;
    const { title, subtitle } = parseTitleAndSubtitle(titlePart);
    if (!title) continue;

    const isbnMatch = mainText.match(/ISBN\s*([\dXx-]{10,20})/i);
    const { isbn10, isbn13 } = normalizeIsbnCandidates([isbnMatch?.[1]]);

    const publisherMatch = mainText.match(
      /\.\s*-\s*[^:]+:\s*([^,]+),\s*(?:cop\.?\s*)?(\d{4})/i
    );
    const publisher = publisherMatch?.[1]?.trim() || null;
    const yearNum = publisherMatch?.[2] ? Number(publisherMatch[2]) : NaN;
    const publishedYear =
      Number.isFinite(yearNum) && yearNum >= 500 && yearNum <= 2100 ? yearNum : null;

    const pageMatch = mainText.match(/(\d+)(?:,\s*\[\d+\])?\s*с\./i);
    const pageCount = pageMatch?.[1] ? Number(pageMatch[1]) : null;

    const seriesMatch = mainText.match(/-\s*\(([^)]+)\)\./);
    const series = seriesMatch?.[1]?.trim() || null;

    let coverUrl: string | null = null;
    const coverBlock = chunk.split("rsl-search-itemdescr-col")[0] ?? "";
    if (!coverBlock.includes("no-cover")) {
      const imgSrc = coverBlock.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];
      if (imgSrc) {
        coverUrl = imgSrc.startsWith("http")
          ? imgSrc
          : `${RSL_BASE}${imgSrc.startsWith("/") ? "" : "/"}${imgSrc}`;
      }
    }

    records.push({
      id,
      title,
      subtitle,
      authors,
      isbn10,
      isbn13,
      publisher,
      publishedYear,
      pageCount: pageCount && pageCount > 0 && pageCount < 50000 ? pageCount : null,
      series,
      coverUrl,
    });
  }

  return records;
}

async function getRslSession(signal: AbortSignal): Promise<RslSession> {
  if (cachedSession && Date.now() - cachedSession.fetchedAt < SESSION_TTL_MS) {
    return cachedSession;
  }

  const res = await fetch(RSL_SEARCH_PAGE, {
    signal,
    headers: {
      "User-Agent": RSL_UA,
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "ru-RU,ru;q=0.9",
    },
  });
  if (!res.ok) {
    throw new Error(`RSL HTTP ${res.status}`);
  }
  const html = await res.text();
  const csrf = html.match(/<meta name="csrf-token" content="([^"]+)"/i)?.[1] ?? "";
  if (!csrf) {
    throw new Error("RSL CSRF token not found");
  }

  const headersWithCookies = res.headers as Headers & { getSetCookie?: () => string[] };
  const cookies = (headersWithCookies.getSetCookie?.() ?? [])
    .map((cookie) => cookie.split(";")[0])
    .filter(Boolean)
    .join("; ");

  cachedSession = { cookies, csrf, fetchedAt: Date.now() };
  return cachedSession;
}

async function postRslSearch(
  isbn: string,
  session: RslSession,
  signal: AbortSignal
): Promise<Response> {
  const params = new URLSearchParams({
    _csrf: session.csrf,
    "SearchFilterForm[elfunds]": "0",
    "SearchFilterForm[nofile]": "0",
    "SearchFilterForm[accessFree]": "0",
    "SearchFilterForm[accessLimited]": "0",
    "SearchFilterForm[pubyearfrom]": "",
    "SearchFilterForm[pubyearto]": "",
    "SearchFilterForm[digitizedDateFrom]": "",
    "SearchFilterForm[digitizedDateTo]": "",
    "SearchFilterForm[enterdatefrom]": "",
    "SearchFilterForm[enterdateto]": "",
    "SearchFilterForm[sortby]": "default",
    "SearchFilterForm[page]": "1",
    "SearchFilterForm[inDodRoom]": "0",
    "SearchFilterForm[search]": isbn,
    "SearchFilterForm[fulltext]": "0",
    "SearchFilterForm[updatedFields][]": "search",
  });

  return fetch(RSL_AJAX_SEARCH, {
    method: "POST",
    signal,
    headers: {
      "User-Agent": RSL_UA,
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With": "XMLHttpRequest",
      "X-CSRF-Token": session.csrf,
      Referer: `${RSL_SEARCH_PAGE}#q=${isbn}`,
      Origin: RSL_BASE,
      Accept: "application/json, text/javascript, */*; q=0.01",
      Cookie: session.cookies,
    },
    body: params.toString(),
  });
}

export async function searchRslByIsbn(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const cleaned = cleanIsbn(query);
  if (!isValidIsbn13(cleaned) && !isValidIsbn10(cleaned)) {
    return [];
  }

  const target = normalizeIsbnCandidates([cleaned]);
  const targetIsbn13 = target.isbn13;
  const searchTerm = targetIsbn13 ?? target.isbn10 ?? cleaned;

  let session = await getRslSession(signal);
  let res = await postRslSearch(searchTerm, session, signal);

  if (res.status === 400) {
    cachedSession = null;
    session = await getRslSession(signal);
    res = await postRslSearch(searchTerm, session, signal);
  }

  if (!res.ok) {
    throw new Error(`RSL HTTP ${res.status}`);
  }

  const data = (await res.json()) as { TotalHits?: number; content?: string };
  if (!data.content) return [];

  const records = parseRslSearchHtml(data.content);
  const matched = records.filter((rec) => {
    if (!targetIsbn13) return true;
    return rec.isbn13 === targetIsbn13;
  });

  const results: ExternalBookCandidate[] = [];
  const seenIds = new Set<string>();

  for (const rec of matched) {
    const key = rec.isbn13 ?? rec.id ?? rec.title;
    if (seenIds.has(key)) continue;
    seenIds.add(key);

    results.push({
      fingerprint: `rsl:${rec.id ?? key}`,
      title: rec.title,
      subtitle: rec.subtitle,
      authors: rec.authors.length > 0 ? rec.authors : ["Неизвестный автор"],
      description: null,
      publisher: rec.publisher,
      publishedYear: rec.publishedYear,
      language: "ru",
      pageCount: rec.pageCount,
      isbn10: rec.isbn10,
      isbn13: rec.isbn13,
      coverUrl: rec.coverUrl,
      subjects: rec.series ? [`Серия: ${rec.series}`] : [],
      source: "rsl",
      externalId: rec.id ?? rec.isbn13 ?? rec.title,
      matchedSources: ["rsl"],
    });

    if (results.length >= limit) break;
  }

  return results;
}
