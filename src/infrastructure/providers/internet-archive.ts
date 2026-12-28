import { normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import type { ExternalBookCandidate } from "./types";

interface ArchiveDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
  year?: string | number | Array<string | number>;
  language?: string | string[];
  publisher?: string | string[];
  isbn?: string | string[];
  description?: string | string[];
}

function firstString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0] : "";
  }
  return typeof value === "string" ? value : "";
}

import { stripHtmlToText } from "./text";

function stripHtml(input?: string | null): string | null {
  return stripHtmlToText(input, 2500);
}

export async function searchInternetArchive(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const sanitized = query.replace(/[\[\]():"{}]/g, " ").replace(/\s+/g, " ").trim();
  if (!sanitized) return [];

  const url = new URL("https://archive.org/advancedsearch.php");
  url.searchParams.set(
    "q",
    `(title:(${sanitized}) OR creator:(${sanitized}) OR isbn:(${sanitized})) AND mediatype:texts`
  );
  for (const field of [
    "identifier",
    "title",
    "creator",
    "year",
    "language",
    "publisher",
    "isbn",
    "description",
  ]) {
    url.searchParams.append("fl[]", field);
  }
  url.searchParams.set("rows", String(Math.min(Math.max(limit, 1), 8)));
  url.searchParams.set("page", "1");
  url.searchParams.set("output", "json");

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0 (Bibliographic Catalog)",
    },
  });

  if (!res.ok) {
    throw new Error(`Internet Archive HTTP ${res.status}`);
  }

  const data = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
  const docs = data.response?.docs ?? [];
  const results: ExternalBookCandidate[] = [];

  for (const doc of docs) {
    const title = firstString(doc.title).trim();
    const identifier = doc.identifier?.trim();
    if (!title || !identifier) continue;

    const rawCreators = Array.isArray(doc.creator)
      ? doc.creator
      : typeof doc.creator === "string"
        ? doc.creator.split(/\s*;\s*/)
        : [];
    const authors = rawCreators.map((a) => a.trim()).slice(0, 4).filter(Boolean);

    const rawIsbns = Array.isArray(doc.isbn)
      ? doc.isbn.flatMap((v) => String(v).split(/[,;\s]+/))
      : typeof doc.isbn === "string"
        ? doc.isbn.split(/[,;\s]+/)
        : [];
    const { isbn10, isbn13 } = normalizeIsbnCandidates(rawIsbns);

    const rawYear = Array.isArray(doc.year) ? doc.year[0] : doc.year;
    const parsedYear = Number(rawYear);
    const publishedYear =
      Number.isFinite(parsedYear) && parsedYear >= 500 && parsedYear <= 2100
        ? Math.trunc(parsedYear)
        : null;

    const langRaw = firstString(doc.language).toLowerCase();
    const language = langRaw.includes("rus")
      ? "ru"
      : langRaw.includes("eng")
        ? "en"
        : langRaw || null;

    results.push({
      fingerprint: `ia:${identifier}`,
      title,
      subtitle: null,
      authors: authors.length > 0 ? authors : ["Неизвестный автор"],
      description: stripHtml(firstString(doc.description)),
      publisher: firstString(doc.publisher) || "Internet Archive",
      publishedYear,
      language,
      pageCount: null,
      isbn10,
      isbn13,
      coverUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
      subjects: [],
      source: "internet_archive",
      externalId: identifier,
      matchedSources: ["internet_archive"],
    });
  }

  return results;
}
