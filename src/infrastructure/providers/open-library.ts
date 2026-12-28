import { cleanIsbn, isValidIsbn10, isValidIsbn13, normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import type { ExternalBookCandidate } from "./types";

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  subtitle?: string;
  author_name?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  isbn?: string[];
  publisher?: string[];
  language?: string[];
  cover_i?: number;
  subject?: string[];
}

export async function searchOpenLibrary(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const potentialIsbn = cleanIsbn(query);
  const url = new URL("https://openlibrary.org/search.json");

  if (isValidIsbn13(potentialIsbn) || isValidIsbn10(potentialIsbn)) {
    url.searchParams.set("isbn", potentialIsbn);
  } else {
    url.searchParams.set("q", query.trim());
  }

  url.searchParams.set("limit", String(Math.min(Math.max(limit, 1), 20)));
  url.searchParams.set(
    "fields",
    "key,title,subtitle,author_name,first_publish_year,number_of_pages_median,isbn,publisher,language,cover_i,subject"
  );

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0 (Bibliographic Catalog)",
    },
  });

  if (!res.ok) {
    throw new Error(`Open Library HTTP ${res.status}`);
  }

  const data = (await res.json()) as { docs?: OpenLibraryDoc[] };
  const docs = data.docs ?? [];
  const results: ExternalBookCandidate[] = [];

  for (const doc of docs) {
    if (!doc.title || !doc.key) continue;
    const { isbn10, isbn13 } = normalizeIsbnCandidates((doc.isbn ?? []).slice(0, 12));
    const coverUrl =
      typeof doc.cover_i === "number" && doc.cover_i > 0
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
        : null;

    results.push({
      fingerprint: `ol:${doc.key}`,
      title: doc.title.trim(),
      subtitle: doc.subtitle?.trim() ?? null,
      authors: doc.author_name?.length ? doc.author_name.slice(0, 4) : ["Неизвестный автор"],
      description: null,
      publisher: doc.publisher?.[0]?.trim() ?? null,
      publishedYear: typeof doc.first_publish_year === "number" ? doc.first_publish_year : null,
      language: doc.language?.[0] ?? null,
      pageCount:
        typeof doc.number_of_pages_median === "number" && doc.number_of_pages_median > 0
          ? doc.number_of_pages_median
          : null,
      isbn10,
      isbn13,
      coverUrl,
      subjects: (doc.subject ?? []).slice(0, 5),
      source: "open_library",
      externalId: doc.key,
      matchedSources: ["open_library"],
    });
  }

  return results;
}
