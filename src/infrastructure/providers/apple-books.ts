import { normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import type { ExternalBookCandidate } from "./types";

interface AppleEbookItem {
  trackId: number;
  trackName?: string;
  artistName?: string;
  description?: string;
  releaseDate?: string;
  genres?: string[];
  artworkUrl100?: string;
}

function stripHtml(text?: string): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

export async function searchAppleBooksCatalog(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("media", "ebook");
  url.searchParams.set("entity", "ebook");
  url.searchParams.set("term", query.trim());
  url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 15)));

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0",
    },
  });

  if (!res.ok) {
    throw new Error(`Books Catalog HTTP ${res.status}`);
  }

  const data = (await res.json()) as { results?: AppleEbookItem[] };
  const items = data.results ?? [];
  const results: ExternalBookCandidate[] = [];

  for (const item of items) {
    if (!item.trackName) continue;

    // Extract embedded ISBN-13 from publisher asset filename when present
    const isbnMatch = item.artworkUrl100?.match(/\b(97[89]\d{10})\b/);
    const { isbn10, isbn13 } = normalizeIsbnCandidates([isbnMatch?.[1]]);

    const hiResCover = item.artworkUrl100
      ? item.artworkUrl100.replace(/\/\d+x\d+bb\./, "/480x480bb.")
      : null;

    const yearMatch = item.releaseDate?.match(/^(\d{4})/);
    const year = yearMatch?.[1] ? Number(yearMatch[1]) : null;

    const authors = item.artistName
      ? item.artistName
          .split(/&|,/g)
          .map((s) => s.trim())
          .filter(Boolean)
      : ["Неизвестный автор"];

    results.push({
      fingerprint: `ab:${item.trackId}`,
      title: item.trackName.trim(),
      subtitle: null,
      authors,
      description: stripHtml(item.description),
      publisher: null,
      publishedYear: year && year >= 500 && year <= 2100 ? year : null,
      language: /[а-яё]/i.test(item.trackName) ? "ru" : null,
      pageCount: null,
      isbn10,
      isbn13,
      coverUrl: hiResCover,
      subjects: (item.genres ?? []).filter((g) => g !== "Books").slice(0, 5),
      source: "apple_books",
      externalId: String(item.trackId),
      matchedSources: ["apple_books"],
    });
  }

  return results;
}
