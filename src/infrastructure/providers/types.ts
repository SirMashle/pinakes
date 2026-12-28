import type { BookSource } from "@/domain/entities/book";

export interface ExternalBookCandidate {
  fingerprint: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  description: string | null;
  publisher: string | null;
  publishedYear: number | null;
  language: string | null;
  pageCount: number | null;
  isbn10: string | null;
  isbn13: string | null;
  coverUrl: string | null;
  subjects: string[];
  source: BookSource;
  externalId: string;
  matchedSources: BookSource[];
}

export interface ProviderDiagnostic {
  provider: BookSource;
  status: "ok" | "error" | "circuit_open";
  latencyMs: number;
  count: number;
  message?: string;
}

export interface FederatedSearchResult {
  query: string;
  cached: boolean;
  items: ExternalBookCandidate[];
  diagnostics: ProviderDiagnostic[];
}
