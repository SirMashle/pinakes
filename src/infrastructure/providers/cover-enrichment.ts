import { searchAstPublisher } from "./ast";
import { containsCyrillic } from "./text";
import type { ExternalBookCandidate } from "./types";

const ENRICH_USER_AGENT = "PinakesArchive/1.0 (Bibliographic Catalog)";

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

async function findOpenLibraryCover(isbn13: string): Promise<string | null> {
  const url = `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false`;
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(3000),
      headers: { "User-Agent": ENRICH_USER_AGENT },
    });
    const contentType = res.headers.get("content-type") ?? "";
    return res.ok && contentType.startsWith("image/") ? url : null;
  } catch {
    return null;
  }
}

async function findAstMatch(item: ExternalBookCandidate): Promise<ExternalBookCandidate | null> {
  const query = [item.title.replace(/[[\]()]/g, " "), item.authors[0] ?? ""]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!query) return null;

  try {
    const results = await searchAstPublisher(query, 5, AbortSignal.timeout(5000));
    if (results.length === 0) return null;

    if (item.isbn13) {
      const exact = results.find((c) => c.isbn13 === item.isbn13 && c.coverUrl);
      if (exact) return exact;
    }

    // Fallback for records whose ISBN is missing/different on ast.ru: match title + first author
    const titleKey = normalizeKey(item.title);
    const authorToken = normalizeKey(item.authors[0] ?? "").split(" ")[0] ?? "";
    const soft = results.find((c) => {
      if (!c.coverUrl) return false;
      if (normalizeKey(c.title) !== titleKey) return false;
      if (!authorToken) return true;
      return normalizeKey(c.authors.join(" ")).includes(authorToken);
    });
    return soft ?? null;
  } catch {
    return null;
  }
}

/**
 * Fills in missing covers for search results:
 *  - Russian-language items are matched against the official АСТ catalog and Open Library covers;
 *  - other items are checked against Open Library Covers API by ISBN.
 */
export async function enrichMissingCovers(items: ExternalBookCandidate[]): Promise<void> {
  const missing = items
    .filter((item) => !item.coverUrl && Boolean(item.isbn13))
    .slice(0, 6);
  if (missing.length === 0) return;

  let astBudget = 2;

  await Promise.allSettled(
    missing.map(async (item) => {
      const isbn13 = item.isbn13;
      if (!isbn13) return;

      const textForLang = `${item.title} ${item.authors.join(" ")}`;
      const useAst = astBudget > 0 && containsCyrillic(textForLang);
      if (useAst) astBudget -= 1;

      const [openLibraryCover, astMatch] = await Promise.all([
        findOpenLibraryCover(isbn13),
        useAst ? findAstMatch(item) : Promise.resolve(null),
      ]);

      if (astMatch?.coverUrl) {
        item.coverUrl = astMatch.coverUrl;
        if (!item.description && astMatch.description) item.description = astMatch.description;
        if (!item.pageCount && astMatch.pageCount) item.pageCount = astMatch.pageCount;
        if (!item.publishedYear && astMatch.publishedYear) item.publishedYear = astMatch.publishedYear;
        if (astMatch.subtitle && !item.subtitle) item.subtitle = astMatch.subtitle;
        if (!item.matchedSources.includes("ast")) {
          item.matchedSources = [...item.matchedSources, "ast"];
        }
      } else if (openLibraryCover) {
        item.coverUrl = openLibraryCover;
        if (!item.matchedSources.includes("open_library")) {
          item.matchedSources = [...item.matchedSources, "open_library"];
        }
      }
    })
  );
}
