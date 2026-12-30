"use client";

import React, { useMemo, useState } from "react";
import { LayoutGrid, List, Plus, Search, X } from "lucide-react";
import {
  READING_STATUS_META,
  type BookEntity,
  type ReadingStatus,
} from "@/domain/entities/book";
import type { LibrarySortField } from "@/application/services/library.service";
import {
  useDeleteBookMutation,
  useLibraryQuery,
  useUpdateBookMutation,
} from "@/presentation/hooks/use-library";
import { useArchiveEnvironment } from "@/presentation/telegram/telegram-provider";
import { GothicDivider } from "@/presentation/components/ornaments/engravings";
import { ArchivePortability } from "@/presentation/components/library/archive-portability";
import { CodicesBar } from "@/presentation/components/library/codices-bar";
import { FolioCard } from "@/presentation/components/library/folio-card";
import { FolioInspector } from "@/presentation/components/library/folio-inspector";
import { HeaderArch } from "@/presentation/components/library/header-arch";
import { RegistryTable } from "@/presentation/components/library/registry-table";
import { SearchScriptorium } from "@/presentation/components/library/search-scriptorium";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/presentation/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/presentation/components/ui/tabs";
import { useArchiveNotice } from "@/presentation/components/ui/toast";
import { cn } from "@/presentation/lib/utils";

export default function PinakesHomePage() {
  const [statusFilter, setStatusFilter] = useState<ReadingStatus | "ALL">("ALL");
  const [activeCodexId, setActiveCodexId] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState("");
  const [sort, setSort] = useState<LibrarySortField>("updated_desc");
  const [viewMode, setViewMode] = useState<"gallery" | "registry">("gallery");

  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [inspectedBookId, setInspectedBookId] = useState<string | null>(null);

  const { haptic } = useArchiveEnvironment();
  const { notify } = useArchiveNotice();

  const libraryQuery = useLibraryQuery();

  const updateBook = useUpdateBookMutation();
  const deleteBook = useDeleteBookMutation();

  const allBooks = useMemo(() => libraryQuery.data?.books ?? [], [libraryQuery.data?.books]);
  const codices = libraryQuery.data?.codices ?? [];
  const summary = libraryQuery.data?.summary;

  const books = useMemo(() => {
    let list = allBooks;
    if (statusFilter !== "ALL") {
      list = list.filter((b) => b.status === statusFilter);
    }
    if (activeCodexId) {
      list = list.filter((b) => b.codexIds.includes(activeCodexId));
    }
    if (localSearch.trim()) {
      const q = localSearch.trim().toLowerCase();
      list = list.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          (b.subtitle?.toLowerCase().includes(q) ?? false) ||
          b.authors.some((a) => a.toLowerCase().includes(q)) ||
          (b.isbn13?.includes(q) ?? false) ||
          (b.isbn10?.toLowerCase().includes(q) ?? false) ||
          (b.publisher?.toLowerCase().includes(q) ?? false) ||
          b.subjects.some((s) => s.toLowerCase().includes(q))
      );
    }

    return [...list].sort((a, b) => {
      switch (sort) {
        case "catalog_asc":
          return a.catalogNumber - b.catalogNumber;
        case "catalog_desc":
          return b.catalogNumber - a.catalogNumber;
        case "title_asc":
          return a.title.localeCompare(b.title, "ru");
        case "year_desc":
          return (b.publishedYear ?? -1) - (a.publishedYear ?? -1);
        case "rating_desc":
          return (b.rating ?? -1) - (a.rating ?? -1);
        case "updated_desc":
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });
  }, [allBooks, statusFilter, activeCodexId, localSearch, sort]);

  const handleQuickStatus = async (book: BookEntity, nextStatus: ReadingStatus) => {
    try {
      await updateBook.mutateAsync({
        id: book.id,
        patch: { status: nextStatus },
      });
      haptic("medium");
      notify({
        title: `Штамп изменён: ${READING_STATUS_META[nextStatus].latin}`,
        detail: `«${book.title}» — ${READING_STATUS_META[nextStatus].label}`,
      });
    } catch (err) {
      notify({
        title: "Ошибка смены полки",
        detail: err instanceof Error ? err.message : "Сбой",
        tone: "carmine",
      });
    }
  };

  const handleDeleteBook = async (book: BookEntity) => {
    try {
      await deleteBook.mutateAsync(book.id);
      haptic("warning");
      notify({
        title: "Фолиант изъят из архива",
        detail: `«${book.title}» удалён из свода`,
      });
    } catch (err) {
      notify({
        title: "Не удалось удалить запись",
        detail: err instanceof Error ? err.message : "Сбой",
        tone: "carmine",
      });
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <HeaderArch
        summary={summary}
        custodianDisplayName={libraryQuery.data?.custodian.displayName}
        onOpenSearch={() => setSearchModalOpen(true)}
        onOpenArchiveModal={() => setArchiveModalOpen(true)}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col">
        {/* Callimachean Tables / Codices Filter Bar */}
        <CodicesBar
          codices={codices}
          activeCodexId={activeCodexId}
          onSelectCodex={setActiveCodexId}
        />

        {/* Status Shelves Navigation (Radix Tabs) */}
        <div className="border-b border-iron bg-surface px-2 sm:px-6">
          <Tabs
            value={statusFilter}
            onValueChange={(val) => {
              haptic("selection");
              setStatusFilter(val as ReadingStatus | "ALL");
            }}
          >
            <TabsList className="grid w-full grid-cols-5 border-b-0 sm:flex">
              <TabsTrigger value="ALL" className="w-full px-1 text-[10px] sm:w-auto sm:px-4 sm:text-xs">
                <span className="sm:hidden">Все</span>
                <span className="hidden sm:inline">Весь свод</span>
                {summary && (
                  <span className="hidden text-[10px] opacity-70 sm:inline">
                    [{summary.total}]
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="IN_LECTIONE" className="w-full px-1 text-[10px] sm:w-auto sm:px-4 sm:text-xs">
                <span>Читаю</span>
                {summary && (
                  <span className="hidden text-[10px] opacity-70 sm:inline">
                    [{summary.byStatus.IN_LECTIONE}]
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="DESIDERATUM" className="w-full px-1 text-[10px] sm:w-auto sm:px-4 sm:text-xs">
                <span className="sm:hidden">Хочу</span>
                <span className="hidden sm:inline">Хочу прочитать</span>
                {summary && (
                  <span className="hidden text-[10px] opacity-70 sm:inline">
                    [{summary.byStatus.DESIDERATUM}]
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="LECTUM" className="w-full px-1 text-[10px] sm:w-auto sm:px-4 sm:text-xs">
                <span>Прочитано</span>
                {summary && (
                  <span className="hidden text-[10px] opacity-70 sm:inline">
                    [{summary.byStatus.LECTUM}]
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="RELICTUM" className="w-full px-1 text-[10px] sm:w-auto sm:px-4 sm:text-xs">
                <span>Отложено</span>
                {summary && (
                  <span className="hidden text-[10px] opacity-70 sm:inline">
                    [{summary.byStatus.RELICTUM}]
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Local Catalog Filter, Sort & View Mode Controls */}
        <div className="flex flex-col gap-3 border-b border-iron bg-elevated/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Поиск внутри вашего архива (заглавие, автор, ISBN)..."
              className="h-10 w-full border border-iron bg-surface pl-8 pr-8 text-base text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none sm:h-9 sm:text-xs"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                aria-label="Сбросить фильтр"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-52">
              <Select
                value={sort}
                onValueChange={(v) => setSort(v as LibrarySortField)}
              >
                <SelectTrigger aria-label="Порядок сортировки">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated_desc">По недавней работе</SelectItem>
                  <SelectItem value="catalog_desc">Новые инвентарные №</SelectItem>
                  <SelectItem value="catalog_asc">От первых записей (№ I)</SelectItem>
                  <SelectItem value="rating_desc">По римскому вердикту</SelectItem>
                  <SelectItem value="year_desc">По году издания</SelectItem>
                  <SelectItem value="title_asc">По алфавиту (А — Я)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="inline-flex border border-iron bg-surface">
              <button
                type="button"
                onClick={() => {
                  haptic("selection");
                  setViewMode("gallery");
                }}
                className={cn(
                  "inline-flex h-9 w-9 items-center justify-center transition-colors",
                  viewMode === "gallery"
                    ? "bg-bronze-dim text-bronze-bright"
                    : "text-ink-faint hover:text-ink"
                )}
                title="Витрина фолиантов"
                aria-label="Витрина фолиантов"
              >
                <LayoutGrid className="h-4 w-4" strokeWidth={1.4} />
              </button>
              <button
                type="button"
                onClick={() => {
                  haptic("selection");
                  setViewMode("registry");
                }}
                className={cn(
                  "inline-flex h-9 w-9 items-center justify-center border-l border-iron transition-colors",
                  viewMode === "registry"
                    ? "bg-bronze-dim text-bronze-bright"
                    : "text-ink-faint hover:text-ink"
                )}
                title="Инвентарный реестр"
                aria-label="Инвентарный реестр"
              >
                <List className="h-4 w-4" strokeWidth={1.4} />
              </button>
            </div>
          </div>
        </div>

        {/* Catalog Body */}
        <section className="flex-1 px-4 py-6 sm:px-6">
          {libraryQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-56 animate-pulse border border-iron bg-surface/60"
                />
              ))}
            </div>
          ) : books.length === 0 ? (
            <div className="arch-frame relative mx-auto my-10 max-w-lg border border-iron bg-surface p-8 text-center space-y-4">
              <p className="font-mono text-[10px] uppercase tracking-inscription text-bronze">
                VACUUM ARCHIVUM
              </p>
              <h2 className="font-lapidary text-2xl text-ink">
                В выбранной рубрике фолиантов не числится
              </h2>
              <p className="text-xs leading-relaxed text-ink-muted">
                Обратитесь к федеративному поиску по открытым библиографическим базам (FantLab,
                официальный каталог АСТ, Google Books, Books Catalog, Open Library, Internet
                Archive, РГБ, Crossref, Gutenberg) или занесите редкое издание вручную через
                скрипторий.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setSearchModalOpen(true)}
                  className="inline-flex items-center gap-2 border border-bronze bg-bronze-dim px-5 py-2.5 font-mono text-xs uppercase tracking-rubric text-bronze-bright transition-colors hover:bg-bronze hover:text-canvas"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Разыскать и внести книгу</span>
                </button>
              </div>
            </div>
          ) : viewMode === "gallery" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {books.map((book) => (
                <FolioCard
                  key={book.id}
                  book={book}
                  onInspect={(id) => {
                    haptic("selection");
                    setInspectedBookId(id);
                  }}
                  onQuickStatus={handleQuickStatus}
                  onDelete={handleDeleteBook}
                />
              ))}
            </div>
          ) : (
            <RegistryTable
              books={books}
              onInspect={(id) => {
                haptic("selection");
                setInspectedBookId(id);
              }}
            />
          )}
        </section>
      </main>

      {/* Classical Colophon Footer */}
      <footer className="mt-auto px-4 pb-8 pt-4 sm:px-6">
        <div className="mx-auto max-w-7xl space-y-3">
          <GothicDivider />
          <div className="flex flex-col items-center justify-between gap-2 text-center font-mono text-[10px] uppercase tracking-inscription text-ink-faint sm:flex-row">
            <span>PINAKES · ΠΙΝΑΚΕΣ · БИБЛИОГРАФИЧЕСКИЙ СВОД</span>
            <span>FANTLAB · АСТ · GOOGLE BOOKS · OPEN LIBRARY · INTERNET ARCHIVE · РГБ · CROSSREF</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <SearchScriptorium
        open={searchModalOpen}
        onOpenChange={setSearchModalOpen}
        existingBooks={allBooks}
        codices={codices}
      />

      <FolioInspector
        bookId={inspectedBookId}
        codices={codices}
        onClose={() => setInspectedBookId(null)}
      />

      <ArchivePortability
        open={archiveModalOpen}
        onOpenChange={setArchiveModalOpen}
      />
    </div>
  );
}
