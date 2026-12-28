"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BookEntity,
  CodexEntity,
  LibrarySummary,
  MarginaliaEntity,
  ReadingStatus,
} from "@/domain/entities/book";
import type {
  CreateBookInput,
  CreateCodexInput,
  CreateMarginaliaInput,
  UpdateBookInput,
} from "@/application/schemas/book.schema";
import type { LibrarySortField } from "@/application/services/library.service";
import type { FederatedSearchResult } from "@/infrastructure/providers/types";
import { useArchiveEnvironment } from "@/presentation/telegram/telegram-provider";

async function apiFetch<T>(
  url: string,
  initData: string,
  init?: RequestInit
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body) {
    headers.set("Content-Type", "application/json");
  }
  if (initData) {
    headers.set("x-telegram-init-data", initData);
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const detail =
      data?.detail || data?.title || `Ошибка запроса к архиву (HTTP ${res.status})`;
    throw new Error(detail);
  }

  return data as T;
}

export interface LibraryResponse {
  books: BookEntity[];
  codices: CodexEntity[];
  summary: LibrarySummary;
  custodian: {
    displayName: string;
    mode: string;
  };
}

export function useLibraryQuery() {
  const { initData } = useArchiveEnvironment();

  return useQuery<LibraryResponse>({
    queryKey: ["library", initData],
    queryFn: () => apiFetch<LibraryResponse>("/api/books", initData),
  });
}

export function useBookDetailQuery(bookId: string | null) {
  const { initData } = useArchiveEnvironment();

  return useQuery<{ book: BookEntity; marginalia: MarginaliaEntity[] }>({
    queryKey: ["book-detail", bookId, initData],
    enabled: Boolean(bookId),
    queryFn: () =>
      apiFetch<{ book: BookEntity; marginalia: MarginaliaEntity[] }>(
        `/api/books/${bookId}`,
        initData
      ),
  });
}

export function useExternalBookSearch(query: string) {
  const { initData } = useArchiveEnvironment();
  const trimmed = query.trim();

  return useQuery<FederatedSearchResult>({
    queryKey: ["external-search", trimmed],
    enabled: trimmed.length >= 2,
    staleTime: 1000 * 60 * 10,
    queryFn: () => {
      const qs = new URLSearchParams({ q: trimmed, limit: "12" });
      return apiFetch<FederatedSearchResult>(
        `/api/search/external?${qs.toString()}`,
        initData
      );
    },
  });
}

export function useAddBookMutation() {
  const qc = useQueryClient();
  const { initData } = useArchiveEnvironment();

  return useMutation({
    mutationFn: (payload: CreateBookInput) =>
      apiFetch<{ book: BookEntity }>("/api/books", initData, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["library"] });
    },
  });
}

export function useUpdateBookMutation() {
  const qc = useQueryClient();
  const { initData } = useArchiveEnvironment();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateBookInput }) =>
      apiFetch<{ book: BookEntity }>(`/api/books/${id}`, initData, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["library"] });
      qc.invalidateQueries({ queryKey: ["book-detail", variables.id] });
    },
  });
}

export function useDeleteBookMutation() {
  const qc = useQueryClient();
  const { initData } = useArchiveEnvironment();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/books/${id}`, initData, {
        method: "DELETE",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["library"] });
    },
  });
}

export function useAddMarginaliaMutation() {
  const qc = useQueryClient();
  const { initData } = useArchiveEnvironment();

  return useMutation({
    mutationFn: ({
      bookId,
      input,
    }: {
      bookId: string;
      input: CreateMarginaliaInput;
    }) =>
      apiFetch<{ marginalia: MarginaliaEntity }>(
        `/api/books/${bookId}/marginalia`,
        initData,
        {
          method: "POST",
          body: JSON.stringify(input),
        }
      ),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["book-detail", vars.bookId] });
      qc.invalidateQueries({ queryKey: ["library"] });
    },
  });
}

export function useDeleteMarginaliaMutation() {
  const qc = useQueryClient();
  const { initData } = useArchiveEnvironment();

  return useMutation({
    mutationFn: ({
      bookId,
      marginaliaId,
    }: {
      bookId: string;
      marginaliaId: string;
    }) =>
      apiFetch<void>(
        `/api/books/${bookId}/marginalia?marginaliaId=${encodeURIComponent(marginaliaId)}`,
        initData,
        { method: "DELETE" }
      ),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["book-detail", vars.bookId] });
      qc.invalidateQueries({ queryKey: ["library"] });
    },
  });
}

export function useCreateCodexMutation() {
  const qc = useQueryClient();
  const { initData } = useArchiveEnvironment();

  return useMutation({
    mutationFn: (input: CreateCodexInput) =>
      apiFetch<{ codex: CodexEntity }>("/api/codices", initData, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["library"] });
    },
  });
}

export function useDeleteCodexMutation() {
  const qc = useQueryClient();
  const { initData } = useArchiveEnvironment();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/codices?id=${encodeURIComponent(id)}`, initData, {
        method: "DELETE",
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["library"] });
    },
  });
}
