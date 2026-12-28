import { describe, expect, it } from "vitest";
import { deduplicateAndMergeCandidates } from "@/infrastructure/providers/federated-search";
import type { ExternalBookCandidate } from "@/infrastructure/providers/types";

describe("Federated Book Deduplication & Metadata Enrichment", () => {
  it("merges duplicate editions across Google Books and Open Library by ISBN-13", () => {
    const googleCandidate: ExternalBookCandidate = {
      fingerprint: "gb:1",
      title: "Имя розы",
      subtitle: null,
      authors: ["Умберто Эко"],
      description: "Подробная аннотация издания романа Умберто Эко.",
      publisher: "Corpus",
      publishedYear: 2018,
      language: "ru",
      pageCount: null,
      isbn10: null,
      isbn13: "9785171061548",
      coverUrl: null,
      subjects: ["Готика"],
      source: "google_books",
      externalId: "gb1",
      matchedSources: ["google_books"],
    };

    const openLibCandidate: ExternalBookCandidate = {
      fingerprint: "ol:1",
      title: "Имя розы",
      subtitle: "Il nome della rosa",
      authors: ["Умберто Эко"],
      description: null,
      publisher: null,
      publishedYear: 2018,
      language: "ru",
      pageCount: 672,
      isbn10: null,
      isbn13: "9785171061548",
      coverUrl: "https://covers.openlibrary.org/b/id/12345-L.jpg",
      subjects: ["Медиевистика"],
      source: "open_library",
      externalId: "/works/OL1W",
      matchedSources: ["open_library"],
    };

    const merged = deduplicateAndMergeCandidates([googleCandidate, openLibCandidate]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.subtitle).toBe("Il nome della rosa");
    expect(merged[0]?.pageCount).toBe(672);
    expect(merged[0]?.coverUrl).toBe("https://covers.openlibrary.org/b/id/12345-L.jpg");
    expect(merged[0]?.description).toContain("Умберто Эко");
    expect(merged[0]?.matchedSources).toEqual(["google_books", "open_library"]);
    expect(merged[0]?.subjects).toEqual(["Готика", "Медиевистика"]);
  });
});
