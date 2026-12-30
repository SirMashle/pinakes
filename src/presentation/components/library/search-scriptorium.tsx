"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Flashlight, FlashlightOff, Loader2, PenLine, ScanLine, Search, X } from "lucide-react";
import {
  cleanIsbn,
  formatIsbnDisplay,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbnCandidates,
} from "@/domain/value-objects/isbn";
import {
  READING_STATUS_META,
  READING_STATUSES,
  SOURCE_LABELS,
  type BookEntity,
  type CodexEntity,
  type ReadingStatus,
} from "@/domain/entities/book";
import type { ExternalBookCandidate } from "@/infrastructure/providers/types";
import {
  useAddBookMutation,
  useExternalBookSearch,
} from "@/presentation/hooks/use-library";
import { useArchiveEnvironment } from "@/presentation/telegram/telegram-provider";
import {
  SCAN_CONFIRMATIONS_REQUIRED,
  ScanConsensus,
} from "@/presentation/lib/isbn-scanner";
import { FolioMonogramCover } from "@/presentation/components/ornaments/engravings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/presentation/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/presentation/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/presentation/components/ui/tabs";
import { useArchiveNotice } from "@/presentation/components/ui/toast";
import { cn } from "@/presentation/lib/utils";

interface SearchScriptoriumProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingBooks: BookEntity[];
  codices: CodexEntity[];
  onBookAdded?: (book: BookEntity) => void;
}

export function SearchScriptorium({
  open,
  onOpenChange,
  existingBooks,
  codices,
  onBookAdded,
}: SearchScriptoriumProps) {
  const [tab, setTab] = useState<"federated" | "manual">("federated");
  const [rawQuery, setRawQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [scannerStatus, setScannerStatus] = useState("");
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [failedCovers, setFailedCovers] = useState<Set<string>>(() => new Set());

  // Manual form states
  const [mTitle, setMTitle] = useState("");
  const [mSubtitle, setMSubtitle] = useState("");
  const [mAuthors, setMAuthors] = useState("");
  const [mPublisher, setMPublisher] = useState("");
  const [mYear, setMYear] = useState("");
  const [mPages, setMPages] = useState("");
  const [mIsbn, setMIsbn] = useState("");
  const [mCoverUrl, setMCoverUrl] = useState("");
  const [mDescription, setMDescription] = useState("");
  const [mStatus, setMStatus] = useState<ReadingStatus>("DESIDERATUM");
  const [mCodexIds, setMCodexIds] = useState<string[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsScrollRef = useRef<HTMLDivElement | null>(null);
  const manualTitleRef = useRef<HTMLInputElement | null>(null);
  const [canAutoFocus, setCanAutoFocus] = useState(false);

  const { haptic, bindBackButton } = useArchiveEnvironment();
  const { notify } = useArchiveNotice();
  const addBook = useAddBookMutation();

  useEffect(() => {
    if (open) {
      const closeHandler = () => onOpenChange(false);
      bindBackButton(closeHandler);
      return () => bindBackButton(null);
    }
  }, [open, onOpenChange, bindBackButton]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(rawQuery.trim());
    }, 380);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  useEffect(() => {
    if (!open) return;
    // Avoid jarring keyboard jump on phones: auto-focus only on desktop widths
    setCanAutoFocus(window.matchMedia("(min-width: 640px)").matches);
  }, [open]);

  useEffect(() => {
    resultsScrollRef.current?.scrollTo({ top: 0 });
  }, [debouncedQuery, tab]);

  // ISBN-13 barcode scanner: ZXing (pure JS, works in Safari/Telegram WebView too),
  // high-resolution rear camera, checksum validation and 3-frame consensus.
  useEffect(() => {
    if (!scannerOpen) return;

    let active = true;
    let stream: MediaStream | null = null;
    let controls: { stop: () => void } | null = null;
    let accepted = false;
    const consensus = new ScanConsensus(SCAN_CONFIRMATIONS_REQUIRED);

    setScannerError(null);
    setScannerStatus("Инициализация камеры…");
    setTorchAvailable(false);
    setTorchOn(false);

    async function startScanner() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setScannerError(
          "Камера недоступна в этом браузере. Введите ISBN вручную в строку поиска."
        );
        setScannerStatus("");
        return;
      }

      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
          await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        if (!active) return;

        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              aspectRatio: { ideal: 16 / 9 },
            },
          });
        } catch {
          // Fallback for devices rejecting high-resolution constraints
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: "environment" },
          });
        }

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          try {
            const caps = (videoTrack.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
              torch?: boolean;
            };
            if (caps.torch) setTorchAvailable(true);
          } catch {
            // torch detection is best-effort
          }
          try {
            await videoTrack.applyConstraints({
              advanced: [{ focusMode: "continuous" } as unknown as MediaTrackConstraintSet],
            });
          } catch {
            // continuous autofocus is not supported on all cameras
          }
        }

        const video = videoRef.current;
        if (!video) return;

        const hints = new Map<number, boolean | number[]>();
        hints.set(DecodeHintType.TRY_HARDER, true);
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);

        const reader = new BrowserMultiFormatReader(
          hints as unknown as ConstructorParameters<typeof BrowserMultiFormatReader>[0],
          { delayBetweenScanAttempts: 130, delayBetweenScanSuccess: 180 }
        );

        setScannerStatus("Наведите камеру на штрихкод ISBN");

        controls = await reader.decodeFromStream(stream, video, (result) => {
          if (!active || accepted || !result) return;

          const outcome = consensus.push(result.getText());
          if (!outcome) return;

          if (outcome.accepted) {
            accepted = true;
            haptic("success");
            setScannerStatus(`ISBN ${outcome.code} подтверждён`);
            setRawQuery(outcome.code);
            setDebouncedQuery(outcome.code);
            setScannerOpen(false);
          } else {
            setScannerStatus(
              `Считываю ISBN ${outcome.code}… подтверждение ${outcome.streak}/${outcome.required}`
            );
          }
        });
      } catch (err) {
        if (!active) return;
        const name = (err as { name?: string } | null)?.name;
        if (name === "NotAllowedError" || name === "SecurityError") {
          setScannerError(
            "Доступ к камере запрещён. Разрешите использование камеры для Telegram и попробуйте снова."
          );
        } else if (name === "NotFoundError" || name === "OverconstrainedError") {
          setScannerError("Камера не найдена на этом устройстве.");
        } else {
          setScannerError("Не удалось запустить сканер. Введите ISBN вручную в строку поиска.");
        }
        setScannerStatus("");
      }
    }

    void startScanner();

    return () => {
      active = false;
      try {
        controls?.stop();
      } catch {
        // ignore scanner cleanup errors
      }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (videoRef.current) {
        try {
          videoRef.current.srcObject = null;
        } catch {
          // ignore
        }
      }
    };
  }, [scannerOpen, haptic]);

  const searchResult = useExternalBookSearch(debouncedQuery);

  const cleanedQueryIsbn = cleanIsbn(debouncedQuery);
  const queryIsValidIsbn =
    isValidIsbn13(cleanedQueryIsbn) || isValidIsbn10(cleanedQueryIsbn);
  const queryLooksLikeIsbn = /^[\d\s-]{10,17}$/.test(debouncedQuery.trim());
  const normalizedQueryIsbn = queryIsValidIsbn
    ? normalizeIsbnCandidates([cleanedQueryIsbn])
    : null;

  const startManualIsbnEntry = (rawIsbn: string) => {
    const pair = normalizeIsbnCandidates([rawIsbn]);
    setMIsbn(pair.isbn13 ?? pair.isbn10 ?? cleanIsbn(rawIsbn));
    setTab("manual");
    haptic("selection");
    setTimeout(() => manualTitleRef.current?.focus(), 150);
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
      haptic("selection");
    } catch {
      setTorchAvailable(false);
    }
  };

  const closeScannerAndFocusInput = () => {
    setScannerOpen(false);
    setTimeout(() => searchInputRef.current?.focus(), 120);
  };

  const isAlreadyInArchive = (candidate: ExternalBookCandidate): boolean => {
    return existingBooks.some((b) => {
      if (candidate.isbn13 && b.isbn13 && candidate.isbn13 === b.isbn13) return true;
      if (b.source === candidate.source && b.externalId === candidate.externalId) return true;
      return false;
    });
  };

  const handleImportCandidate = async (
    candidate: ExternalBookCandidate,
    status: ReadingStatus
  ) => {
    const lockKey = `${candidate.fingerprint}:${status}`;
    setAddingKey(lockKey);
    try {
      const res = await addBook.mutateAsync({
        title: candidate.title,
        subtitle: candidate.subtitle,
        authors: candidate.authors,
        description: candidate.description,
        publisher: candidate.publisher,
        publishedYear: candidate.publishedYear,
        language: candidate.language,
        pageCount: candidate.pageCount,
        isbn10: candidate.isbn10,
        isbn13: candidate.isbn13,
        coverUrl: candidate.coverUrl,
        subjects: candidate.subjects,
        source: candidate.source,
        externalId: candidate.externalId,
        status,
      });
      haptic("success");
      notify({
        title: "Фолиант занесён в каталог",
        detail: `«${res.book.title}» · ${READING_STATUS_META[status].latin}`,
      });
      onBookAdded?.(res.book);
    } catch (err) {
      haptic("error");
      notify({
        title: "Не удалось внести запись",
        detail: err instanceof Error ? err.message : "Ошибка сохранения",
        tone: "carmine",
      });
    } finally {
      setAddingKey(null);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const authorsList = mAuthors
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean);

    if (!mTitle.trim() || authorsList.length === 0) return;

    try {
      const res = await addBook.mutateAsync({
        title: mTitle.trim(),
        subtitle: mSubtitle.trim() || null,
        authors: authorsList,
        publisher: mPublisher.trim() || null,
        publishedYear: mYear ? Number(mYear) : null,
        pageCount: mPages ? Number(mPages) : null,
        isbn13: mIsbn.trim() || null,
        coverUrl: mCoverUrl.trim() || null,
        description: mDescription.trim() || null,
        source: "manual",
        status: mStatus,
        codexIds: mCodexIds,
      });
      haptic("success");
      notify({
        title: "Рукописный формуляр создан",
        detail: `«${res.book.title}» добавлен под № ${String(res.book.catalogNumber).padStart(4, "0")}`,
      });
      setMTitle("");
      setMSubtitle("");
      setMAuthors("");
      setMPublisher("");
      setMYear("");
      setMPages("");
      setMIsbn("");
      setMCoverUrl("");
      setMDescription("");
      setMCodexIds([]);
      onBookAdded?.(res.book);
      onOpenChange(false);
    } catch (err) {
      haptic("error");
      notify({
        title: "Ошибка заполнения формуляра",
        detail: err instanceof Error ? err.message : "Проверьте введённые поля",
        tone: "carmine",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Пополнение Книгохранилища</DialogTitle>
          <DialogDescription className="text-[10px] leading-relaxed sm:text-[11px]">
            ФЕДЕРАТИВНЫЙ ПОИСК ПО ОТКРЫТЫМ РЕЕСТРАМ И РУЧНОЙ СКРИПТОРИЙ
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "federated" | "manual")}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <TabsList className="w-full px-0 sm:px-5">
            <TabsTrigger value="federated" className="flex-1 sm:flex-none">
              Открытые источники
            </TabsTrigger>
            <TabsTrigger value="manual" className="flex-1 sm:flex-none">
              Ручной скрипторий
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: FEDERATED OPEN-SOURCE SEARCH */}
          <TabsContent
            value="federated"
            className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-3 sm:gap-4 sm:p-5"
          >
            <div className="flex shrink-0 gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-bronze"
                  strokeWidth={1.5}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={rawQuery}
                  onChange={(e) => setRawQuery(e.target.value)}
                  placeholder="Заглавие, автор или ISBN (например: Мастер и Маргарита, 9785171061548)..."
                  autoFocus={canAutoFocus}
                  className="h-11 w-full border border-iron-strong bg-sunken pl-9 pr-9 text-base text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none sm:h-10 sm:text-sm"
                />
                {rawQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setRawQuery("");
                      setDebouncedQuery("");
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                    aria-label="Очистить запрос"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setScannerOpen((prev) => !prev)}
                className={cn(
                  "inline-flex h-11 shrink-0 touch-manipulation items-center gap-2 border px-3 font-mono text-xs uppercase tracking-rubric transition-colors sm:h-10",
                  scannerOpen
                    ? "border-bronze bg-bronze-dim text-bronze-bright"
                    : "border-iron bg-elevated text-ink-muted hover:border-bronze/60 hover:text-ink"
                )}
                title="Сканировать штрихкод ISBN-13 камерой"
                aria-label="Сканировать штрихкод ISBN-13 камерой"
              >
                <ScanLine className="h-4 w-4 text-bronze" strokeWidth={1.5} />
                <span className="hidden sm:inline">ISBN</span>
              </button>
            </div>

            <div
              ref={resultsScrollRef}
              className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5 sm:space-y-4"
            >
              {/* Quick Classical / Modern Query Suggestions when empty */}
              {debouncedQuery.length < 2 && !scannerOpen && (
                <div className="border border-iron bg-sunken/50 p-3 space-y-3 sm:p-4">
                  <p className="font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
                    Подключённые открытые библиографические базы
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-xs sm:grid-cols-3 lg:grid-cols-4 sm:gap-2">
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">FANTLAB</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Российские издательства: АСТ, Эксмо, Азбука, серии и ISBN
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">ИЗДАТЕЛЬСТВО АСТ</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Официальный каталог АСТ: новинки, серии, обложки и описания
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">GOOGLE BOOKS</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Крупнейший индекс, русскоязычные издания любых издательств
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">BOOKS CATALOG</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Русские и мировые электронные издания, аннотации, обложки
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">OPEN LIBRARY</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Мировой свод Internet Archive, ISBN и первоиздания
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">INTERNET ARCHIVE</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Оцифрованные книги и тексты из открытых коллекций
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">РГБ</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Каталог Российской государственной библиотеки: поиск по ISBN, выходные данные
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">CROSSREF</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Академические монографии, научные труды и издательства
                      </div>
                    </div>
                    <div className="border border-iron bg-surface p-2">
                      <div className="text-bronze">GUTENBERG</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted font-sans">
                        Античный и классический корпус текстов
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 sm:gap-2 sm:pt-1">
                    <span className="font-mono text-[10px] uppercase text-ink-faint">Примеры:</span>
                    {[
                      "Мастер и Маргарита",
                      "Стивен Кинг",
                      "Фукидид История",
                      "Платон Государство",
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          setRawQuery(sample);
                          setDebouncedQuery(sample);
                        }}
                        className="border border-iron bg-surface px-2 py-1 font-serif text-xs text-ink-muted transition-colors hover:border-bronze hover:text-ink"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Camera ISBN Scanner Viewport */}
            {scannerOpen && (
              <div className="border border-bronze/60 bg-sunken p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-rubric text-bronze">
                  <span>Сканер штрихкода ISBN-13</span>
                  <div className="flex items-center gap-2">
                    {torchAvailable && !scannerError && (
                      <button
                        type="button"
                        onClick={() => void toggleTorch()}
                        className={cn(
                          "inline-flex items-center gap-1 border px-2 py-1 text-[10px] uppercase tracking-rubric transition-colors",
                          torchOn
                            ? "border-bronze bg-bronze-dim text-bronze-bright"
                            : "border-iron bg-surface text-ink-muted hover:text-ink"
                        )}
                      >
                        {torchOn ? (
                          <FlashlightOff className="h-3 w-3" />
                        ) : (
                          <Flashlight className="h-3 w-3" />
                        )}
                        <span>{torchOn ? "Выключить свет" : "Подсветка"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setScannerOpen(false)}
                      className="text-ink-muted hover:text-ink"
                    >
                      Закрыть
                    </button>
                  </div>
                </div>

                {scannerError ? (
                  <div className="space-y-3 py-3 text-center">
                    <p className="mx-auto max-w-md text-xs leading-relaxed text-carmine-ink">
                      {scannerError}
                    </p>
                    <button
                      type="button"
                      onClick={closeScannerAndFocusInput}
                      className="border border-iron bg-surface px-3 py-1.5 font-mono text-[11px] uppercase tracking-rubric text-ink-muted hover:border-bronze hover:text-ink"
                    >
                      Ввести ISBN вручную
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative mx-auto h-52 w-full max-w-md overflow-hidden border border-iron bg-black">
                      <video
                        ref={videoRef}
                        autoPlay
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="relative h-24 w-[84%] max-w-[320px] border border-bronze/60 bg-black/5">
                          <span className="absolute -left-px -top-px h-4 w-4 border-l-2 border-t-2 border-bronze-bright" />
                          <span className="absolute -right-px -top-px h-4 w-4 border-r-2 border-t-2 border-bronze-bright" />
                          <span className="absolute -bottom-px -left-px h-4 w-4 border-b-2 border-l-2 border-bronze-bright" />
                          <span className="absolute -bottom-px -right-px h-4 w-4 border-b-2 border-r-2 border-bronze-bright" />
                          <span className="absolute left-1 right-1 top-1/2 h-px bg-carmine/80" />
                        </div>
                      </div>
                    </div>
                    <p className="text-center font-mono text-[11px] text-ink-muted">
                      {scannerStatus || "Держите штрихкод в рамке 1–2 секунды"}
                    </p>
                    <p className="text-center font-mono text-[10px] leading-relaxed text-ink-faint">
                      Номер проверяется по контрольной цифре и принимается только после трёх
                      одинаковых считываний подряд
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Provider Telemetry Bar */}
            {searchResult.data && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-iron py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                <div className="flex flex-wrap items-center gap-3">
                  {searchResult.data.diagnostics.map((d) => (
                    <span key={d.provider} className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-block h-1.5 w-1.5",
                          d.status === "ok" ? "bg-verdigris" : "bg-carmine"
                        )}
                      />
                      <span>{SOURCE_LABELS[d.provider]}</span>
                      <span className="text-ink-muted">
                        ({d.count} · {d.latencyMs} мс)
                      </span>
                    </span>
                  ))}
                </div>
                {searchResult.data.cached && (
                  <span className="text-bronze">ЛОКАЛЬНЫЙ КЭШ АРХИВА</span>
                )}
              </div>
            )}

            {/* Results */}
            <div className="space-y-2.5">
              {searchResult.isFetching && (
                <div className="flex items-center justify-center gap-2.5 py-12 font-mono text-xs uppercase tracking-rubric text-bronze">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Опрос открытых книгохранилищ...</span>
                </div>
              )}

              {!searchResult.isFetching &&
                debouncedQuery.length >= 2 &&
                searchResult.data?.items.length === 0 && (
                  <div className="arch-frame relative border border-iron bg-sunken/50 p-6 text-center space-y-3">
                    {queryIsValidIsbn && normalizedQueryIsbn ? (
                      <>
                        <p className="font-mono text-[10px] uppercase tracking-inscription text-bronze">
                          ISBN{" "}
                          {formatIsbnDisplay(
                            normalizedQueryIsbn.isbn13,
                            normalizedQueryIsbn.isbn10
                          ) ?? cleanedQueryIsbn}
                        </p>
                        <p className="font-serif text-base text-ink">
                          ISBN корректен, но издание пока не найдено в открытых каталогах
                        </p>
                        <p className="mx-auto max-w-md font-mono text-[11px] leading-relaxed text-ink-muted">
                          Возможно, это новинка или редкий тираж, которого ещё нет в FantLab,
                          Google Books, Open Library, РГБ и других базах. Занесите книгу вручную —
                          ISBN уже подставлен в формуляр.
                        </p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => startManualIsbnEntry(cleanedQueryIsbn)}
                            className="inline-flex items-center gap-2 border border-bronze bg-bronze-dim px-4 py-2 font-mono text-xs uppercase tracking-rubric text-bronze-bright transition-colors hover:bg-bronze hover:text-canvas"
                          >
                            <PenLine className="h-3.5 w-3.5" />
                            <span>Занести вручную по ISBN</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="font-serif text-base text-ink">
                          В открытых источниках совпадений не обнаружено
                        </p>
                        <p className="font-mono text-xs text-ink-muted">
                          {queryLooksLikeIsbn
                            ? "Проверьте ISBN — контрольная цифра не сходится. "
                            : ""}
                          Уточните запрос или оформите редкое издание через вкладку «Ручной
                          скрипторий».
                        </p>
                      </>
                    )}
                  </div>
                )}

              {!searchResult.isFetching &&
                searchResult.data?.items.map((item) => {
                  const alreadyOwned = isAlreadyInArchive(item);
                  return (
                    <div
                      key={item.fingerprint}
                      className="flex gap-3 border border-iron bg-elevated/40 p-2.5 sm:p-3.5"
                    >
                      <div className="h-24 w-16 shrink-0 overflow-hidden border border-iron bg-sunken sm:h-28 sm:w-20">
                        {item.coverUrl && !failedCovers.has(item.fingerprint) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.coverUrl}
                            alt={item.title}
                            className="h-full w-full object-cover"
                            loading="lazy"
                            onError={() =>
                              setFailedCovers((prev) => {
                                const next = new Set(prev);
                                next.add(item.fingerprint);
                                return next;
                              })
                            }
                          />
                        ) : (
                          <FolioMonogramCover
                            compact
                            title={item.title}
                            author={item.authors[0]}
                          />
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-serif text-base font-semibold text-ink">
                              {item.title}
                            </h4>
                            <span className="border border-iron px-1.5 py-0.5 font-mono text-[9px] uppercase text-bronze">
                              {item.matchedSources.map((s) => SOURCE_LABELS[s]).join(" + ")}
                            </span>
                          </div>
                          {item.subtitle && (
                            <p className="font-serif text-xs italic text-ink-muted">
                              {item.subtitle}
                            </p>
                          )}
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {item.authors.join(", ")}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px] text-ink-faint">
                            {item.publishedYear && <span>{item.publishedYear} г.</span>}
                            {item.publisher && <span>{item.publisher}</span>}
                            {item.pageCount && <span>{item.pageCount} стр.</span>}
                            {item.isbn13 && <span>ISBN {item.isbn13}</span>}
                          </div>
                          {item.description && (
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {alreadyOwned ? (
                            <span className="inline-flex items-center gap-1.5 border border-bronze/50 bg-bronze-dim px-2.5 py-1 font-mono text-[10px] uppercase tracking-rubric text-bronze-bright">
                              <Check className="h-3 w-3" />
                              Уже в вашем своде
                            </span>
                          ) : (
                            <>
                              {(["DESIDERATUM", "IN_LECTIONE", "LECTUM"] as const).map((st) => {
                                const busy = addingKey === `${item.fingerprint}:${st}`;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    disabled={Boolean(addingKey)}
                                    onClick={() => handleImportCandidate(item, st)}
                                    className={cn(
                                      "border px-2.5 py-1 font-mono text-[10px] uppercase tracking-rubric transition-colors disabled:opacity-50",
                                      st === "DESIDERATUM"
                                        ? "border-bronze bg-bronze-dim text-bronze-bright hover:bg-bronze hover:text-canvas"
                                        : "border-iron bg-surface text-ink-muted hover:border-bronze/60 hover:text-ink"
                                    )}
                                  >
                                    {busy ? "Запись..." : READING_STATUS_META[st].label}
                                  </button>
                                );
                              })}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
            </div>
          </TabsContent>

          {/* TAB 2: MANUAL SCRIPTORIUM */}
          <TabsContent value="manual" className="min-h-0 flex-1 overflow-y-auto p-3 safe-bottom sm:p-5">
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Заглавие фолианта *
                  </label>
                  <input
                    ref={manualTitleRef}
                    type="text"
                    required
                    value={mTitle}
                    onChange={(e) => setMTitle(e.target.value)}
                    placeholder="Например: Поэтика"
                    className="h-10 w-full border border-iron bg-sunken px-3 text-base text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none sm:h-9 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Оригинальное заглавие / подзаголовок
                  </label>
                  <input
                    type="text"
                    value={mSubtitle}
                    onChange={(e) => setMSubtitle(e.target.value)}
                    placeholder="Περὶ ποιητικῆς"
                    className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Автор(ы) через запятую *
                  </label>
                  <input
                    type="text"
                    required
                    value={mAuthors}
                    onChange={(e) => setMAuthors(e.target.value)}
                    placeholder="Аристотель"
                    className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Полка хранения (Статус)
                  </label>
                  <Select
                    value={mStatus}
                    onValueChange={(val) => setMStatus(val as ReadingStatus)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {READING_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {READING_STATUS_META[st].latin} · {READING_STATUS_META[st].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Издательство / серия
                  </label>
                  <input
                    type="text"
                    value={mPublisher}
                    onChange={(e) => setMPublisher(e.target.value)}
                    placeholder="Литературные памятники"
                    className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                      Год издания
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={2100}
                      value={mYear}
                      onChange={(e) => setMYear(e.target.value)}
                      placeholder="1998"
                      className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                      Страниц
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      value={mPages}
                      onChange={(e) => setMPages(e.target.value)}
                      placeholder="320"
                      className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                      ISBN
                    </label>
                    <input
                      type="text"
                      value={mIsbn}
                      onChange={(e) => setMIsbn(e.target.value)}
                      placeholder="978-5-..."
                      className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Ссылка на обложку (необязательно)
                  </label>
                  <input
                    type="url"
                    value={mCoverUrl}
                    onChange={(e) => setMCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />
                </div>

                {codices.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                      Причислить к таблицам (сводам)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {codices.map((c) => {
                        const checked = mCodexIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setMCodexIds((prev) =>
                                checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                              )
                            }
                            className={cn(
                              "border px-2.5 py-1 font-serif text-xs transition-colors",
                              checked
                                ? "border-bronze bg-bronze-dim text-bronze-bright"
                                : "border-iron bg-sunken text-ink-muted hover:text-ink"
                            )}
                          >
                            {c.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Библиографическая аннотация
                  </label>
                  <textarea
                    rows={3}
                    value={mDescription}
                    onChange={(e) => setMDescription(e.target.value)}
                    placeholder="Краткое описание содержания или особенностей издания..."
                    className="w-full border border-iron bg-sunken p-3 text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-iron pt-4">
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="border border-iron bg-surface px-4 py-2 font-mono text-xs uppercase tracking-rubric text-ink-muted hover:text-ink"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={addBook.isPending}
                  className="border border-bronze bg-bronze-dim px-5 py-2 font-mono text-xs uppercase tracking-rubric text-bronze-bright transition-colors hover:bg-bronze hover:text-canvas disabled:opacity-50"
                >
                  {addBook.isPending ? "Внесение..." : "Занести в свод"}
                </button>
              </div>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
