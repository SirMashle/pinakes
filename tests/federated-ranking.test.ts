import { describe, expect, it } from "vitest";
import { rankFederatedCandidates } from "@/infrastructure/providers/federated-search";
import type { ExternalBookCandidate } from "@/infrastructure/providers/types";

function makeCandidate(
  id: string,
  source: ExternalBookCandidate["source"],
  matchedSources: ExternalBookCandidate["matchedSources"] = [source]
): ExternalBookCandidate {
  return {
    fingerprint: id,
    title: `Book ${id}`,
    subtitle: null,
    authors: ["Author"],
    description: null,
    publisher: null,
    publishedYear: null,
    language: null,
    pageCount: null,
    isbn10: null,
    isbn13: null,
    coverUrl: null,
    subjects: [],
    source,
    externalId: id,
    matchedSources,
  };
}

describe("Federated result interleaving", () => {
  it("round-robins top items across providers before appending the rest", () => {
    const candidates = [
      makeCandidate("f1", "fantlab"),
      makeCandidate("f2", "fantlab"),
      makeCandidate("f3", "fantlab"),
      makeCandidate("g1", "google_books"),
      makeCandidate("g2", "google_books"),
      makeCandidate("a1", "apple_books"),
      makeCandidate("a2", "apple_books"),
    ];

    const ranked = rankFederatedCandidates(candidates, 2).map((c) => c.fingerprint);

    expect(ranked.slice(0, 6)).toEqual(["f1", "g1", "a1", "f2", "g2", "a2"]);
    expect(ranked.slice(6)).toEqual(["f3"]);
  });

  it("uses the first matched source as the bucket key and keeps every item once", () => {
    const candidates = [
      makeCandidate("f1", "fantlab"),
      makeCandidate("g1", "google_books", ["google_books"]),
      makeCandidate("f2", "fantlab"),
    ];

    const ranked = rankFederatedCandidates(candidates, 1);
    expect(ranked).toHaveLength(3);
    expect(new Set(ranked.map((c) => c.fingerprint)).size).toBe(3);
    expect(ranked[0]?.fingerprint).toBe("f1");
    expect(ranked[1]?.fingerprint).toBe("g1");
    expect(ranked[2]?.fingerprint).toBe("f2");
  });
});
