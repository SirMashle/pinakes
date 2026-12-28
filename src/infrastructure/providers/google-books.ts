import { cleanIsbn, isValidIsbn10, isValidIsbn13, normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import type { ExternalBookCandidate } from "./types";

interface GoogleVolumeItem {
  id: string;
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
    pageCount?: number;
    categories?: string[];
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
    };
    language?: string;
  };
}

function sanitizeGoogleCover(url?: string): string | null {
  if (!url) return null;
  return url
    .replace(/^http:\/\//i, "https://")
    .replace(/&edge=curl/gi, "");
}

function parseYear(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/\b(\d{4})\b/);
  if (!match?.[1]) return null;
  const year = Number(match[1]);
  return year >= 500 && year <= 2100 ? year : null;
}

function stripHtml(text?: string): string | null {
  if (!text) return null;
  const cleaned = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : null;
}

export async function searchGoogleBooks(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const potentialIsbn = cleanIsbn(query);
  const formattedQuery =
    isValidIsbn13(potentialIsbn) || isValidIsbn10(potentialIsbn)
      ? `isbn:${potentialIsbn}`
      : query.trim();

  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", formattedQuery);
  url.searchParams.set("maxResults", String(Math.min(Math.max(limit, 1), 20)));
  url.searchParams.set("printType", "books");

  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) {
    url.searchParams.set("key", apiKey);
  }

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0",
    },
  });

  if (!res.ok) {
    throw new Error(`Google Books HTTP ${res.status}`);
  }

  const data = (await res.json()) as { items?: GoogleVolumeItem[] };
  const items = data.items ?? [];
  const results: ExternalBookCandidate[] = [];

  for (const item of items) {
    const info = item.volumeInfo;
    if (!info?.title) continue;

    const rawIds = (info.industryIdentifiers ?? []).map((i) => i.identifier);
    const { isbn10, isbn13 } = normalizeIsbnCandidates(rawIds);

    results.push({
      fingerprint: `gb:${item.id}`,
      title: info.title.trim(),
      subtitle: info.subtitle?.trim() ?? null,
      authors: info.authors?.length ? info.authors.map((a) => a.trim()) : ["Неизвестный автор"],
      description: stripHtml(info.description),
      publisher: info.publisher?.trim() ?? null,
      publishedYear: parseYear(info.publishedDate),
      language: info.language?.trim() ?? null,
      pageCount: typeof info.pageCount === "number" && info.pageCount > 0 ? info.pageCount : null,
      isbn10,
      isbn13,
      coverUrl: sanitizeGoogleCover(info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail),
      subjects: (info.categories ?? []).slice(0, 5),
      source: "google_books",
      externalId: item.id,
      matchedSources: ["google_books"],
    });
  }

  return results;
}
