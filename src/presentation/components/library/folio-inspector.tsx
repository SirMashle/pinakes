"use client";

import React, { useEffect, useState } from "react";
import { Feather, Quote, Trash2 } from "lucide-react";
import {
  READING_STATUS_META,
  READING_STATUSES,
  SOURCE_LABELS,
  type CodexEntity,
  type MarginaliaType,
  type ReadingStatus,
} from "@/domain/entities/book";
import { formatIsbnDisplay } from "@/domain/value-objects/isbn";
import { formatAnno, formatCatalogIndex, toRoman } from "@/domain/value-objects/roman";
import {
  useAddMarginaliaMutation,
  useBookDetailQuery,
  useDeleteBookMutation,
  useDeleteMarginaliaMutation,
  useUpdateBookMutation,
} from "@/presentation/hooks/use-library";
import { useArchiveEnvironment } from "@/presentation/telegram/telegram-provider";
import {
  FolioMonogramCover,
  GothicDivider,
  StatusStamp,
} from "@/presentation/components/ornaments/engravings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/presentation/components/ui/dialog";
import { Progress } from "@/presentation/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/presentation/components/ui/tabs";
import { useArchiveNotice } from "@/presentation/components/ui/toast";
import { cn } from "@/presentation/lib/utils";

interface FolioInspectorProps {
  bookId: string | null;
  codices: CodexEntity[];
  onClose: () => void;
}

export function FolioInspector({ bookId, codices, onClose }: FolioInspectorProps) {
  const { data, isLoading } = useBookDetailQuery(bookId);
  const updateBook = useUpdateBookMutation();
  const deleteBook = useDeleteBookMutation();
  const addMarginalia = useAddMarginaliaMutation();
  const deleteMarginalia = useDeleteMarginaliaMutation();

  const { haptic, bindBackButton } = useArchiveEnvironment();
  const { notify } = useArchiveNotice();

  const [activeTab, setActiveTab] = useState<"reading" | "marginalia" | "passport">("reading");
  const [pageDraft, setPageDraft] = useState("");
  const [totalPagesDraft, setTotalPagesDraft] = useState("");
  const [verdictDraft, setVerdictDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Marginalia form
  const [mType, setMType] = useState<MarginaliaType>("QUOTE");
  const [mContent, setMContent] = useState("");
  const [mPage, setMPage] = useState("");
  const [mChapter, setMChapter] = useState("");

  // Passport edit form
  const [editTitle, setEditTitle] = useState("");
  const [editSubtitle, setEditSubtitle] = useState("");
  const [editAuthors, setEditAuthors] = useState("");
  const [editPublisher, setEditPublisher] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editIsbn, setEditIsbn] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const book = data?.book;
  const notes = data?.marginalia ?? [];

  useEffect(() => {
    if (bookId) {
      bindBackButton(onClose);
      return () => bindBackButton(null);
    }
  }, [bookId, onClose, bindBackButton]);

  useEffect(() => {
    if (book) {
      setPageDraft(String(book.currentPage));
      setTotalPagesDraft(book.pageCount ? String(book.pageCount) : "");
      setVerdictDraft(book.personalVerdict ?? "");
      setEditTitle(book.title);
      setEditSubtitle(book.subtitle ?? "");
      setEditAuthors(book.authors.join(", "));
      setEditPublisher(book.publisher ?? "");
      setEditYear(book.publishedYear ? String(book.publishedYear) : "");
      setEditIsbn(book.isbn13 ?? book.isbn10 ?? "");
      setEditDescription(book.description ?? "");
      setConfirmDelete(false);
    }
  }, [book]);

  const handleStatusChange = async (nextStatus: ReadingStatus) => {
    if (!book || book.status === nextStatus) return;
    try {
      await updateBook.mutateAsync({ id: book.id, patch: { status: nextStatus } });
      haptic("medium");
      notify({
        title: `Штамп изменён: ${READING_STATUS_META[nextStatus].latin}`,
        detail: `«${book.title}» — ${READING_STATUS_META[nextStatus].label}`,
      });
    } catch (err) {
      notify({
        title: "Не удалось сменить статус",
        detail: err instanceof Error ? err.message : "Ошибка",
        tone: "carmine",
      });
    }
  };

  const handleProgressSave = async (nextPage?: number) => {
    if (!book) return;
    const parsedCurrent = nextPage !== undefined ? nextPage : Number(pageDraft || "0");
    const parsedTotal = totalPagesDraft.trim() ? Number(totalPagesDraft) : null;

    if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) return;

    const clampedCurrent =
      parsedTotal && parsedCurrent > parsedTotal ? parsedTotal : parsedCurrent;

    const autoStatus: ReadingStatus | undefined =
      parsedTotal && clampedCurrent >= parsedTotal
        ? "LECTUM"
        : clampedCurrent > 0 && book.status === "DESIDERATUM"
          ? "IN_LECTIONE"
          : undefined;

    try {
      await updateBook.mutateAsync({
        id: book.id,
        patch: {
          currentPage: clampedCurrent,
          pageCount: parsedTotal,
          ...(autoStatus ? { status: autoStatus } : {}),
        },
      });
      haptic("light");
      notify({
        title:
          autoStatus === "LECTUM"
            ? "Фолиант завершён (LECTUM)"
            : `Закладка перенесена на стр. ${clampedCurrent}`,
      });
    } catch (err) {
      notify({
        title: "Ошибка обновления прогресса",
        detail: err instanceof Error ? err.message : "Проверьте номер страницы",
        tone: "carmine",
      });
    }
  };

  const handleRatingSelect = async (rating: number) => {
    if (!book) return;
    const nextRating = book.rating === rating ? null : rating;
    await updateBook.mutateAsync({
      id: book.id,
      patch: { rating: nextRating },
    });
    haptic("selection");
  };

  const handleSaveVerdict = async () => {
    if (!book) return;
    await updateBook.mutateAsync({
      id: book.id,
      patch: { personalVerdict: verdictDraft.trim() || null },
    });
    haptic("success");
    notify({ title: "Личный вердикт сохранён в формуляре" });
  };

  const handleToggleCodex = async (codexId: string) => {
    if (!book) return;
    const exists = book.codexIds.includes(codexId);
    const nextIds = exists
      ? book.codexIds.filter((id) => id !== codexId)
      : [...book.codexIds, codexId];
    await updateBook.mutateAsync({
      id: book.id,
      patch: { codexIds: nextIds },
    });
    haptic("selection");
  };

  const handleAddMarginalia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book || !mContent.trim()) return;
    try {
      await addMarginalia.mutateAsync({
        bookId: book.id,
        input: {
          type: mType,
          content: mContent.trim(),
          pageNumber: mPage ? Number(mPage) : null,
          chapter: mChapter.trim() || null,
        },
      });
      haptic("success");
      setMContent("");
      setMPage("");
      setMChapter("");
      notify({
        title: mType === "QUOTE" ? "Выписка внесена в маргиналии" : "Заметка на полях сохранена",
      });
    } catch (err) {
      notify({
        title: "Не удалось сохранить запись",
        detail: err instanceof Error ? err.message : "Ошибка",
        tone: "carmine",
      });
    }
  };

  const handleSavePassport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!book || !editTitle.trim()) return;
    const authorsArr = editAuthors
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (authorsArr.length === 0) return;

    try {
      await updateBook.mutateAsync({
        id: book.id,
        patch: {
          title: editTitle.trim(),
          subtitle: editSubtitle.trim() || null,
          authors: authorsArr,
          publisher: editPublisher.trim() || null,
          publishedYear: editYear ? Number(editYear) : null,
          isbn13: editIsbn.trim() || null,
          description: editDescription.trim() || null,
        },
      });
      haptic("success");
      notify({ title: "Библиографический паспорт обновлён" });
    } catch (err) {
      notify({
        title: "Ошибка обновления паспорта",
        detail: err instanceof Error ? err.message : "Ошибка",
        tone: "carmine",
      });
    }
  };

  const handleDeleteBook = async () => {
    if (!book) return;
    await deleteBook.mutateAsync(book.id);
    haptic("warning");
    notify({
      title: "Фолиант изъят из архива",
      detail: `Запись «${book.title}» удалена`,
    });
    onClose();
  };

  const progressPct =
    book?.pageCount && book.pageCount > 0
      ? Math.min(100, Math.round((book.currentPage / book.pageCount) * 100))
      : null;

  return (
    <Dialog
      open={Boolean(bookId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        {isLoading || !book ? (
          <div className="p-12 text-center">
            <DialogTitle className="sr-only">Загрузка формуляра</DialogTitle>
            <DialogDescription>ИЗВЛЕЧЕНИЕ ФОРМУЛЯРА ИЗ ХРАНИЛИЩА...</DialogDescription>
          </div>
        ) : (
          <>
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[9px] uppercase leading-relaxed tracking-rubric text-bronze sm:text-[10px] sm:tracking-inscription">
                <span>{formatCatalogIndex(book.catalogNumber)}</span>
                <span>·</span>
                <span>ИСТОЧНИК: {SOURCE_LABELS[book.source]}</span>
              </div>
              <DialogTitle className="line-clamp-2 font-serif text-xl font-semibold leading-tight sm:text-2xl">
                {book.title}
              </DialogTitle>
              <DialogDescription className="line-clamp-2 font-sans text-xs normal-case tracking-normal text-ink-muted">
                {book.authors.join(", ")}
                {book.publishedYear ? ` · ${formatAnno(book.publishedYear)}` : ""}
              </DialogDescription>
            </DialogHeader>

            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as "reading" | "marginalia" | "passport")}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <TabsList className="grid w-full grid-cols-3 px-0 sm:flex sm:px-5">
                <TabsTrigger value="reading" className="w-full sm:w-auto">
                  <span className="sm:hidden">Чтение</span>
                  <span className="hidden sm:inline">Формуляр и Чтение</span>
                </TabsTrigger>
                <TabsTrigger value="marginalia" className="w-full sm:w-auto">
                  Маргиналии&nbsp;[{notes.length}]
                </TabsTrigger>
                <TabsTrigger value="passport" className="w-full sm:w-auto">
                  <span className="sm:hidden">Паспорт</span>
                  <span className="hidden sm:inline">Паспорт издания</span>
                </TabsTrigger>
              </TabsList>

              {/* TAB 1: READING, PROGRESS, ROMAN VERDICT & CODICES */}
              <TabsContent
                value="reading"
                className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4 safe-bottom sm:p-5 sm:space-y-5"
              >
                {/* Top Folio Overview */}
                <div className="flex gap-3 sm:gap-4">
                  <div className="h-32 w-[88px] shrink-0 overflow-hidden border border-iron bg-sunken sm:h-44 sm:w-32">
                    {book.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FolioMonogramCover
                        title={book.title}
                        author={book.authors[0]}
                        catalogNumber={book.catalogNumber}
                      />
                    )}
                  </div>

                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusStamp status={book.status} />
                      {formatIsbnDisplay(book.isbn13, book.isbn10) && (
                        <span className="border border-iron bg-sunken px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                          ISBN {formatIsbnDisplay(book.isbn13, book.isbn10)}
                        </span>
                      )}
                    </div>

                    {book.subtitle && (
                      <p className="font-serif text-sm italic text-ink-muted">
                        {book.subtitle}
                      </p>
                    )}

                    {book.publisher && (
                      <p className="font-mono text-xs text-ink-muted">
                        Издание: {book.publisher}
                      </p>
                    )}

                    {book.description && (
                      <p className="line-clamp-4 text-xs leading-relaxed text-ink-muted">
                        {book.description}
                      </p>
                    )}
                  </div>
                </div>

                <GothicDivider label="СТАТУС ХРАНЕНИЯ" />

                {/* Status Shelf Selector */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {READING_STATUSES.map((st) => {
                    const meta = READING_STATUS_META[st];
                    const active = book.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(st)}
                        className={cn(
                          "flex flex-col items-start border p-2.5 text-left transition-colors",
                          active
                            ? "border-bronze bg-bronze-dim text-bronze-bright"
                            : "border-iron bg-sunken/50 text-ink-muted hover:border-iron-strong hover:text-ink"
                        )}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-rubric">
                          {meta.latin}
                        </span>
                        <span className="mt-0.5 text-xs">{meta.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tactile Page Progress */}
                <div className="border border-iron bg-sunken/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
                      Закладка и объём тома
                    </span>
                    {progressPct !== null && (
                      <span className="font-mono text-xs text-bronze">
                        Прочитано {progressPct}%
                      </span>
                    )}
                  </div>

                  {progressPct !== null && <Progress value={progressPct} />}

                  <div className="flex flex-wrap items-end gap-2.5">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] text-ink-muted">
                        Текущая стр.
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={pageDraft}
                        onChange={(e) => setPageDraft(e.target.value)}
                        className="h-9 w-24 border border-iron bg-surface px-2.5 font-mono text-xs text-ink focus:border-bronze focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] text-ink-muted">
                        Всего стр.
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={totalPagesDraft}
                        onChange={(e) => setTotalPagesDraft(e.target.value)}
                        placeholder="—"
                        className="h-9 w-24 border border-iron bg-surface px-2.5 font-mono text-xs text-ink focus:border-bronze focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleProgressSave()}
                      className="h-9 border border-bronze bg-bronze-dim px-3 font-mono text-[11px] uppercase tracking-rubric text-bronze-bright hover:bg-bronze hover:text-canvas"
                    >
                      Обновить лист
                    </button>

                    <div className="flex items-center gap-1.5 ml-auto">
                      {[15, 30].map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => handleProgressSave(book.currentPage + step)}
                          className="h-9 border border-iron bg-surface px-2.5 font-mono text-[11px] text-ink-muted hover:border-bronze hover:text-ink"
                        >
                          +{step} стр.
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Roman Numeral Verdict (I - V) & Colophon */}
                <div className="grid gap-4 sm:grid-cols-5">
                  <div className="sm:col-span-2 border border-iron bg-sunken/50 p-4 space-y-2.5">
                    <span className="block font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
                      Римский вердикт (I — V)
                    </span>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((val) => {
                        const selected = book.rating === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleRatingSelect(val)}
                            className={cn(
                              "h-10 border font-lapidary text-sm transition-colors",
                              selected
                                ? "border-bronze bg-bronze text-canvas font-semibold"
                                : "border-iron bg-surface text-ink-muted hover:border-bronze/60 hover:text-ink"
                            )}
                          >
                            {toRoman(val)}
                          </button>
                        );
                      })}
                    </div>
                    <p className="font-mono text-[10px] text-ink-faint">
                      {book.rating
                        ? `Присвоена ступень ${toRoman(book.rating)} из V`
                        : "Оценка ещё не вынесена"}
                    </p>
                  </div>

                  <div className="sm:col-span-3 border border-iron bg-sunken/50 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
                        Колофон · Личный вердикт
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveVerdict}
                        className="font-mono text-[10px] uppercase tracking-rubric text-bronze hover:text-bronze-bright"
                      >
                        Сохранить запись
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={verdictDraft}
                      onChange={(e) => setVerdictDraft(e.target.value)}
                      placeholder="Краткое резюме ценности труда, перевода или впечатления..."
                      className="w-full border border-iron bg-surface p-2.5 font-serif text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                    />
                  </div>
                </div>

                {/* Codices Membership */}
                {codices.length > 0 && (
                  <div className="border border-iron bg-sunken/50 p-4 space-y-2.5">
                    <span className="block font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
                      Принадлежность к таблицам (Сводам)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {codices.map((codex) => {
                        const linked = book.codexIds.includes(codex.id);
                        return (
                          <button
                            key={codex.id}
                            type="button"
                            onClick={() => handleToggleCodex(codex.id)}
                            className={cn(
                              "border px-3 py-1 font-serif text-xs transition-colors",
                              linked
                                ? "border-bronze bg-bronze-dim text-bronze-bright"
                                : "border-iron bg-surface text-ink-muted hover:border-iron-strong hover:text-ink"
                            )}
                          >
                            {codex.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* TAB 2: MARGINALIA (QUOTES & NOTES) */}
              <TabsContent
                value="marginalia"
                className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4 safe-bottom sm:p-5 sm:space-y-5"
              >
                <form
                  onSubmit={handleAddMarginalia}
                  className="border border-iron bg-sunken/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMType("QUOTE")}
                        className={cn(
                          "inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-rubric",
                          mType === "QUOTE"
                            ? "border-bronze bg-bronze-dim text-bronze-bright"
                            : "border-iron bg-surface text-ink-muted"
                        )}
                      >
                        <Quote className="h-3 w-3" />
                        Выписка (Цитата)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMType("NOTE")}
                        className={cn(
                          "inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-rubric",
                          mType === "NOTE"
                            ? "border-bronze bg-bronze-dim text-bronze-bright"
                            : "border-iron bg-surface text-ink-muted"
                        )}
                      >
                        <Feather className="h-3 w-3" />
                        Заметка на полях
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={mPage}
                        onChange={(e) => setMPage(e.target.value)}
                        placeholder="Стр."
                        className="h-8 w-20 border border-iron bg-surface px-2 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                      />
                      <input
                        type="text"
                        value={mChapter}
                        onChange={(e) => setMChapter(e.target.value)}
                        placeholder="Глава / песнь"
                        className="h-8 w-36 border border-iron bg-surface px-2 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                      />
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    required
                    value={mContent}
                    onChange={(e) => setMContent(e.target.value)}
                    placeholder={
                      mType === "QUOTE"
                        ? "Дословная выписка из текста фолианта..."
                        : "Собственное рассуждение или комментарий на полях..."
                    }
                    className="w-full border border-iron bg-surface p-3 font-serif text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={addMarginalia.isPending}
                      className="border border-bronze bg-bronze-dim px-4 py-1.5 font-mono text-xs uppercase tracking-rubric text-bronze-bright hover:bg-bronze hover:text-canvas disabled:opacity-50"
                    >
                      Внести в маргиналии
                    </button>
                  </div>
                </form>

                {notes.length === 0 ? (
                  <div className="border border-iron bg-sunken/30 p-8 text-center">
                    <p className="font-serif text-base text-ink-muted">
                      Поля этого фолианта пока чисты
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-ink-faint">
                      Выписывайте ключевые фрагменты и мысли с указанием листа
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {notes.map((entry) => (
                      <div
                        key={entry.id}
                        className="border border-iron bg-elevated/40 p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
                          <div className="flex items-center gap-2">
                            <span className="text-bronze">
                              {entry.type === "QUOTE" ? "EXCERPTUM · ЦИТАТА" : "GLOSSA · ЗАМЕТКА"}
                            </span>
                            {entry.pageNumber && <span>· СТР. {entry.pageNumber}</span>}
                            {entry.chapter && <span>· {entry.chapter}</span>}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              deleteMarginalia.mutate({
                                bookId: book.id,
                                marginaliaId: entry.id,
                              })
                            }
                            className="text-ink-faint hover:text-carmine-ink"
                            aria-label="Удалить запись"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <blockquote
                          className={cn(
                            "text-sm leading-relaxed text-ink",
                            entry.type === "QUOTE"
                              ? "border-l-2 border-bronze pl-3.5 font-serif text-base italic"
                              : "font-sans"
                          )}
                        >
                          {entry.content}
                        </blockquote>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* TAB 3: BIBLIOGRAPHIC PASSPORT & DANGER ZONE */}
              <TabsContent
                value="passport"
                className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4 safe-bottom sm:p-5 sm:space-y-5"
              >
                <form onSubmit={handleSavePassport} className="space-y-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                        Заглавие
                      </label>
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink focus:border-bronze focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                        Подзаголовок / оригинал
                      </label>
                      <input
                        type="text"
                        value={editSubtitle}
                        onChange={(e) => setEditSubtitle(e.target.value)}
                        className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink focus:border-bronze focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                        Авторы (через запятую)
                      </label>
                      <input
                        type="text"
                        required
                        value={editAuthors}
                        onChange={(e) => setEditAuthors(e.target.value)}
                        className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink focus:border-bronze focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                        Издательство
                      </label>
                      <input
                        type="text"
                        value={editPublisher}
                        onChange={(e) => setEditPublisher(e.target.value)}
                        className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink focus:border-bronze focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                          Год
                        </label>
                        <input
                          type="number"
                          value={editYear}
                          onChange={(e) => setEditYear(e.target.value)}
                          className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs text-ink focus:border-bronze focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                          ISBN
                        </label>
                        <input
                          type="text"
                          value={editIsbn}
                          onChange={(e) => setEditIsbn(e.target.value)}
                          className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs text-ink focus:border-bronze focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                        Аннотация
                      </label>
                      <textarea
                        rows={4}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="w-full border border-iron bg-sunken p-3 text-sm text-ink focus:border-bronze focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={updateBook.isPending}
                      className="border border-bronze bg-bronze-dim px-4 py-2 font-mono text-xs uppercase tracking-rubric text-bronze-bright hover:bg-bronze hover:text-canvas"
                    >
                      Сохранить паспортные данные
                    </button>
                  </div>
                </form>

                <div className="border-t border-iron pt-4 flex items-center justify-between gap-4">
                  <div className="text-xs text-ink-muted">
                    Изъятие фолианта необратимо удалит карточку и привязанные к ней маргиналии.
                  </div>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="shrink-0 border border-carmine/70 bg-carmine/10 px-3.5 py-2 font-mono text-xs uppercase tracking-rubric text-carmine-ink hover:bg-carmine hover:text-white"
                    >
                      Изъять фолиант
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="border border-iron px-3 py-2 font-mono text-xs text-ink-muted"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteBook}
                        className="border border-carmine bg-carmine px-3.5 py-2 font-mono text-xs uppercase tracking-rubric text-white"
                      >
                        Подтвердить изъятие
                      </button>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
