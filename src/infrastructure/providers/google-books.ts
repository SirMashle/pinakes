import { cleanIsbn, isValidIsbn10, isValidIsbn13, normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import { containsCyrillic, stripHtmlToText } from "./text";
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

interface GoogleVolumesResponse {
  items?: GoogleVolumeItem[];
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

function mapGoogleItem(item: GoogleVolumeItem): ExternalBookCandidate | null {
  const info = item.volumeInfo;
  if (!info?.title) return null;

  const rawIds = (info.industryIdentifiers ?? []).map((i) => i.identifier);
  const { isbn10, isbn13 } = normalizeIsbnCandidates(rawIds);

  return {
    fingerprint: `gb:${item.id}`,
    title: info.title.trim(),
    subtitle: info.subtitle?.trim() ?? null,
    authors: info.authors?.length ? info.authors.map((a) => a.trim()) : ["Неизвестный автор"],
    description: stripHtmlToText(info.description, 4000),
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
  };
}

async function requestGoogleVolumes(params: {
  q: string;
  maxResults: number;
  langRestrictRu: boolean;
  signal: AbortSignal;
}): Promise<GoogleVolumesResponse> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", params.q);
  url.searchParams.set("maxResults", String(params.maxResults));
  url.searchParams.set("printType", "books");
  if (params.langRestrictRu) {
    url.searchParams.set("langRestrict", "ru");
  }

  const apiKey = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (apiKey) {
    url.searchParams.set("key", apiKey);
  }

  const res = await fetch(url.toString(), {
    signal: params.signal,
    headers: {
      Accept: "application/json",
      "User-Agent": "PinakesArchive/1.0",
    },
  });

  if (!res.ok) {
    throw new Error(`Google Books HTTP ${res.status}`);
  }

  return (await res.json()) as GoogleVolumesResponse;
}

export async function searchGoogleBooks(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const potentialIsbn = cleanIsbn(query);
  const isIsbnQuery = isValidIsbn13(potentialIsbn) || isValidIsbn10(potentialIsbn);
  const formattedQuery = isIsbnQuery ? `isbn:${potentialIsbn}` : query.trim();
  const cyrillicQuery = containsCyrillic(formattedQuery);
  const maxResults = isIsbnQuery
    ? Math.min(Math.max(limit, 1), 5)
    : Math.min(Math.max(limit * 2, 12), 20);

  const mainPromise = requestGoogleVolumes({
    q: formattedQuery,
    maxResults,
    langRestrictRu: cyrillicQuery,
    signal,
  });

  // For Cyrillic queries also ask Google Books directly for АСТ editions:
  // its relevance ranking often buries mass-market Russian publishers under
  // public-domain retellings and foreign-language editions.
  const shouldTargetAst =
    cyrillicQuery && !isIsbnQuery && !/(^|[^\p{L}])АСТ([^\p{L}]|$)/iu.test(query);
  const astPromise: Promise<GoogleVolumesResponse | null> = shouldTargetAst
    ? requestGoogleVolumes({
        q: `inpublisher:АСТ ${query.trim()}`,
        maxResults: 10,
        langRestrictRu: true,
        signal,
      }).catch(() => null)
    : Promise.resolve(null);

  const [mainData, astData] = await Promise.all([mainPromise, astPromise]);

  const mainItems = (mainData.items ?? []).filter(Boolean);
  const astItems = (astData?.items ?? []).filter(
    (item) => /АСТ/i.test(item.volumeInfo?.publisher ?? "")
  );

  const seen = new Set<string>();
  const combinedItems: GoogleVolumeItem[] = [];
  const pushItems = (items: GoogleVolumeItem[]) => {
    for (const item of items) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      combinedItems.push(item);
    }
  };

  // Place АСТ-targeted editions early (right after the two top main matches)
  // so they stay visible in the interleaved federated results.
  pushItems(mainItems.slice(0, 2));
  pushItems(astItems);
  pushItems(mainItems.slice(2));

  const results: ExternalBookCandidate[] = [];
  for (const item of combinedItems) {
    const mapped = mapGoogleItem(item);
    if (mapped) results.push(mapped);
  }

  return results;
}
