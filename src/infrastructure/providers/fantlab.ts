import { normalizeIsbnCandidates } from "@/domain/value-objects/isbn";
import { decodeHtmlEntities } from "./text";
import type { ExternalBookCandidate } from "./types";

const FANTLAB_API = "https://api.fantlab.ru";
const FANTLAB_IMAGE_BASE = "https://fantlab.ru";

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

export async function searchFantLab(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<ExternalBookCandidate[]> {
  const url = new URL(`${FANTLAB_API}/search-editions`);
  url.searchParams.set("q", query.trim());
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

  const items = (raw as FantLabSearchEdition[])
    .filter((item) => typeof item?.edition_id === "number" && Boolean(item.name))
    .slice(0, Math.min(Math.max(limit, 1), 6));

  const details = await Promise.all(
    items.map(async (item) => {
      try {
        const detailRes = await fetch(`${FANTLAB_API}/edition/${item.edition_id}`, {
          signal,
          headers: {
            Accept: "application/json",
            "User-Agent": "PinakesArchive/1.0 (Bibliographic Catalog)",
          },
        });
        if (!detailRes.ok) return null;
        return (await detailRes.json()) as FantLabEditionDetail;
      } catch {
        return null;
      }
    })
  );

  const results: ExternalBookCandidate[] = [];

  items.forEach((item, index) => {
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
