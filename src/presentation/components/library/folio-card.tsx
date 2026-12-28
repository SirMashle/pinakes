"use client";

import React, { useState } from "react";
import { BookMarked, Feather, MoreVertical, Trash2 } from "lucide-react";
import { READING_STATUS_META, READING_STATUSES, type BookEntity, type ReadingStatus } from "@/domain/entities/book";
import { formatCatalogIndex, toRoman } from "@/domain/value-objects/roman";
import {
  FolioMonogramCover,
  RomanRatingBadge,
  StatusStamp,
} from "@/presentation/components/ornaments/engravings";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/presentation/components/ui/dropdown-menu";
import { Progress } from "@/presentation/components/ui/progress";

interface FolioCardProps {
  book: BookEntity;
  onInspect: (bookId: string) => void;
  onQuickStatus: (book: BookEntity, status: ReadingStatus) => void;
  onDelete: (book: BookEntity) => void;
}

export function FolioCard({ book, onInspect, onQuickStatus, onDelete }: FolioCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const progressPct =
    book.pageCount && book.pageCount > 0
      ? Math.min(100, Math.round((book.currentPage / book.pageCount) * 100))
      : null;

  return (
    <article
      onClick={() => onInspect(book.id)}
      className="arch-frame group relative flex cursor-pointer flex-col justify-between border border-iron bg-surface transition-colors hover:border-bronze/60"
    >
      {/* Top Registry Strip */}
      <div className="flex items-center justify-between border-b border-iron bg-sunken/60 px-3.5 py-1.5">
        <span className="font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
          {formatCatalogIndex(book.catalogNumber)}
        </span>

        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {book.marginaliaCount > 0 && (
            <span
              className="inline-flex items-center gap-1 font-mono text-[10px] text-bronze"
              title={`Маргиналий и выписок: ${book.marginaliaCount}`}
            >
              <Feather className="h-3 w-3" strokeWidth={1.4} />
              {book.marginaliaCount}
            </span>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-6 w-6 items-center justify-center text-ink-faint transition-colors hover:text-ink"
                aria-label="Действия с фолиантом"
              >
                <MoreVertical className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {READING_STATUSES.map((st) => (
                <DropdownMenuItem
                  key={st}
                  disabled={book.status === st}
                  onSelect={() => onQuickStatus(book, st)}
                >
                  <BookMarked className="h-3.5 w-3.5 text-bronze" strokeWidth={1.4} />
                  <span>
                    {READING_STATUS_META[st].latin} · {READING_STATUS_META[st].label}
                  </span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-carmine-ink focus:text-carmine-ink"
                onSelect={() => onDelete(book)}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                <span>Изъять из архива</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex gap-4 p-4">
        {/* Cover Plate (2:3 Architectural Ratio) */}
        <div className="relative h-36 w-24 shrink-0 overflow-hidden border border-iron bg-sunken">
          {book.coverUrl && !imgFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={book.coverUrl}
              alt={book.title}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover contrast-[1.03] saturate-[0.88] transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : (
            <FolioMonogramCover
              title={book.title}
              author={book.authors[0]}
              catalogNumber={book.catalogNumber}
            />
          )}
        </div>

        {/* Bibliographic Details */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-snug text-ink transition-colors group-hover:text-bronze-bright">
              {book.title}
            </h3>
            {book.subtitle && (
              <p className="mt-0.5 line-clamp-1 font-serif text-xs italic text-ink-muted">
                {book.subtitle}
              </p>
            )}
            <p className="mt-1.5 line-clamp-1 text-xs font-medium text-ink-muted">
              {book.authors.join(", ")}
            </p>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-wider text-ink-faint">
              {book.publishedYear && (
                <span>
                  {book.publishedYear}{" "}
                  {book.publishedYear <= 3999 ? `(${toRoman(book.publishedYear)})` : ""}
                </span>
              )}
              {book.publishedYear && book.pageCount && <span>·</span>}
              {book.pageCount && <span>{book.pageCount} стр.</span>}
            </div>

            {book.personalVerdict && (
              <p className="line-clamp-2 border-l border-bronze/50 pl-2 font-serif text-xs italic text-ink-muted">
                {book.personalVerdict}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Footer Status & Progress Bar */}
      <div className="border-t border-iron bg-elevated/40 px-4 py-2.5 space-y-2">
        {book.status === "IN_LECTIONE" && (
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted">
              <span>
                Стр. {book.currentPage}
                {book.pageCount ? ` из ${book.pageCount}` : ""}
              </span>
              {progressPct !== null && <span className="text-bronze">{progressPct}%</span>}
            </div>
            {progressPct !== null && <Progress value={progressPct} />}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <StatusStamp status={book.status} />
          <RomanRatingBadge rating={book.rating} />
        </div>
      </div>
    </article>
  );
}
