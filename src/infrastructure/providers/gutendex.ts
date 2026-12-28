import type { ExternalBookCandidate } from "./types";

interface GutendexAuthor {
  name: string;
}

interface GutendexBook {
  id: number;
  title: string;
  authors?: GutendexAuthor[];
  summaries?: string[];
  subjects?: string[];
  languages?: string[];
  formats?: Record<string, string>;
}

function normalizeGutenbergAuthor(raw: string): string {
  const parts = raw.split(",").map((s) => s.trim());
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${parts[1]} ${parts[0]}`;
  }
  return raw.trim();
}

export async function searchGutendex(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  // Skip ISBN-only numeric searches on Gutendex since Project Gutenberg indexes public domain texts by title/author
  if (/^[0-9Xx-\s]{10,17}$/.test(query.trim())) {
    return [];
  }

  const url = new URL("https://gutendex.com/books/");
  url.searchParams.set("search", query.trim());

  const res = await fetch(url.toString(), {
    signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0",
    },
  });

  if (!res.ok) {
    throw new Error(`Gutendex HTTP ${res.status}`);
  }

  const data = (await res.json()) as { results?: GutendexBook[] };
  const books = (data.results ?? []).slice(0, limit);

  return books.map((book) => {
    const cover = book.formats?.["image/jpeg"] ?? null;
    const authors = book.authors?.length
      ? book.authors.map((a) => normalizeGutenbergAuthor(a.name))
      : ["Античный / Классический корпус"];

    return {
      fingerprint: `gt:${book.id}`,
      title: book.title.trim(),
      subtitle: null,
      authors,
      description: book.summaries?.[0]?.trim() ?? null,
      publisher: "Project Gutenberg Scriptorium",
      publishedYear: null,
      language: book.languages?.[0] ?? null,
      pageCount: null,
      isbn10: null,
      isbn13: null,
      coverUrl: cover,
      subjects: (book.subjects ?? []).slice(0, 5),
      source: "gutendex",
      externalId: String(book.id),
      matchedSources: ["gutendex"],
    };
  });
}
