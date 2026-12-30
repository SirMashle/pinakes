import {
  cleanIsbn,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbnCandidates,
} from "@/domain/value-objects/isbn";
import type { ExternalBookCandidate } from "./types";

interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}

interface CrossrefWork {
  DOI: string;
  title?: string[];
  subtitle?: string[];
  author?: CrossrefAuthor[];
  publisher?: string;
  ISBN?: string[];
  subject?: string[];
  language?: string;
  issued?: {
    "date-parts"?: number[][];
  };
}

export async function searchCrossrefBooks(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  // Crossref bibliographic search treats ISBNs as loose tokens and returns noise;
  // ISBN lookups are handled by dedicated sources (РГБ, Google Books, Open Library, etc.).
  const cleanedIsbn = cleanIsbn(query);
  if (isValidIsbn13(cleanedIsbn) || isValidIsbn10(cleanedIsbn)) {
    return [];
  }

  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("query.bibliographic", query.trim());
  url.searchParams.set("filter", "type:book,type:monograph");
  url.searchParams.set("rows", String(Math.min(Math.max(limit, 1), 12)));

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0 (Bibliographic Catalog)",
    },
  });

  if (!res.ok) {
    throw new Error(`Crossref HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    message?: { items?: CrossrefWork[] };
  };
  const items = data.message?.items ?? [];
  const results: ExternalBookCandidate[] = [];

  for (const work of items) {
    const title = work.title?.[0]?.trim();
    if (!title) continue;

    const authors = (work.author ?? [])
      .map((a) => [a.given, a.family].filter(Boolean).join(" ") || a.name || "")
      .map((s) => s.trim())
      .filter(Boolean);

    const rawIsbns = (work.ISBN ?? []).map((s) => s.replace(/^https?:\/\/id\.crossref\.org\/isbn\//i, ""));
    const { isbn10, isbn13 } = normalizeIsbnCandidates(rawIsbns);
    const year = work.issued?.["date-parts"]?.[0]?.[0] ?? null;

    results.push({
      fingerprint: `cr:${work.DOI}`,
      title,
      subtitle: work.subtitle?.[0]?.trim() ?? null,
      authors: authors.length > 0 ? authors.slice(0, 4) : ["Коллектив авторов"],
      description: null,
      publisher: work.publisher?.trim() ?? null,
      publishedYear: typeof year === "number" && year >= 500 && year <= 2100 ? year : null,
      language: work.language ?? null,
      pageCount: null,
      isbn10,
      isbn13,
      coverUrl: isbn13 ? `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false` : null,
      subjects: (work.subject ?? []).slice(0, 5),
      source: "crossref",
      externalId: work.DOI,
      matchedSources: ["crossref"],
    });
  }

  return results;
}
