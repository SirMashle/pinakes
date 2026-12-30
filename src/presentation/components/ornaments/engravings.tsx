import React from "react";
import { READING_STATUS_META, type ReadingStatus } from "@/domain/entities/book";
import { toRoman } from "@/domain/value-objects/roman";
import { cn } from "@/presentation/lib/utils";

/**
 * Geometric Greek Pediment + Gothic Lancet Arch Seal for PINAKES (Πίνακες).
 */
export function PinakesSeal({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 44 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 text-bronze", className)}
      aria-hidden="true"
    >
      {/* Classical outer pediment & base */}
      <path d="M22 2L41 11H3L22 2Z" stroke="currentColor" strokeWidth="1.1" />
      <line x1="3" y1="45" x2="41" y2="45" stroke="currentColor" strokeWidth="1.2" />
      <line x1="6" y1="42" x2="38" y2="42" stroke="currentColor" strokeWidth="0.9" />
      {/* Outer columns */}
      <line x1="7" y1="11" x2="7" y2="42" stroke="currentColor" strokeWidth="1.1" />
      <line x1="37" y1="11" x2="37" y2="42" stroke="currentColor" strokeWidth="1.1" />
      {/* Gothic pointed lancet arch inside */}
      <path
        d="M12 42V25C12 18.5 16.5 14 22 12.5C27.5 14 32 18.5 32 25V42"
        stroke="currentColor"
        strokeWidth="1"
      />
      {/* Greek Pi (Π) monogram */}
      <path
        d="M17 24H27M19 24V35M25 24V35M17.2 35H20.8M23.2 35H26.8"
        stroke="currentColor"
        strokeWidth="1.15"
      />
    </svg>
  );
}

/**
 * Architectural hairline divider with central gothic quatrefoil diamond.
 */
export function GothicDivider({ className, label }: { className?: string; label?: string }) {
  return (
    <div className={cn("flex items-center gap-3 select-none", className)} aria-hidden="true">
      <div className="h-px flex-1 bg-iron" />
      {label ? (
        <span className="font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
          {label}
        </span>
      ) : (
        <svg viewBox="0 0 24 10" className="h-2.5 w-6 text-bronze/75" fill="none">
          <path d="M12 1L16 5L12 9L8 5L12 1Z" stroke="currentColor" strokeWidth="1" />
          <circle cx="3" cy="5" r="1" fill="currentColor" />
          <circle cx="21" cy="5" r="1" fill="currentColor" />
        </svg>
      )}
      <div className="h-px flex-1 bg-iron" />
    </div>
  );
}

/**
 * Engraved bookbinding plate when external cover is absent or unavailable.
 */
export function FolioMonogramCover({
  title,
  author,
  catalogNumber,
  compact = false,
  className,
}: {
  title: string;
  author?: string;
  catalogNumber?: number;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex h-full w-full select-none flex-col justify-between overflow-hidden border border-iron bg-sunken text-center",
        compact ? "p-1" : "p-2.5 sm:p-3",
        className
      )}
    >
      {/* Inner gothic arch engraving */}
      <svg
        viewBox="0 0 120 170"
        fill="none"
        className={cn(
          "pointer-events-none absolute inset-0 h-full w-full text-bronze/25",
          compact && "opacity-70"
        )}
        preserveAspectRatio="none"
      >
        <rect x="5" y="5" width="110" height="160" stroke="currentColor" strokeWidth="0.8" />
        <rect x="9" y="9" width="102" height="152" stroke="currentColor" strokeWidth="0.5" />
        <path
          d="M16 155V62C16 36 36 19 60 13C84 19 104 36 104 62V155"
          stroke="currentColor"
          strokeWidth="0.9"
        />
        <circle cx="60" cy="34" r="5" stroke="currentColor" strokeWidth="0.7" />
      </svg>

      <div className={cn("relative z-10", compact ? "pt-0.5" : "pt-0.5")}>
        <span
          className={cn(
            "font-mono uppercase text-bronze",
            compact
              ? "text-[6px] leading-none tracking-[0.12em]"
              : "text-[9px] tracking-inscription"
          )}
        >
          {catalogNumber ? `TAB. ${toRoman(catalogNumber)}` : "EX LIBRIS"}
        </span>
      </div>

      <div
        className={cn(
          "relative z-10 my-auto flex items-center justify-center",
          compact ? "px-0.5 py-0.5" : "px-1.5 py-1"
        )}
      >
        <p
          className={cn(
            "w-full break-words font-serif font-medium text-ink",
            compact
              ? "line-clamp-3 text-[8px] leading-[1.15]"
              : "line-clamp-4 text-xs leading-snug sm:text-sm"
          )}
        >
          {title}
        </p>
      </div>

      <div className={cn("relative z-10", compact ? "pb-0.5" : "pb-0.5")}>
        <p
          className={cn(
            "truncate font-mono uppercase text-ink-muted",
            compact ? "text-[6px] leading-none tracking-wide" : "text-[9px] tracking-wider"
          )}
        >
          {author ?? "Аноним"}
        </p>
      </div>
    </div>
  );
}

/**
 * Archival status stamp (LECTUM / IN LECTIONE / DESIDERATUM / RELICTUM).
 */
export function StatusStamp({
  status,
  compact = false,
  className,
}: {
  status: ReadingStatus;
  compact?: boolean;
  className?: string;
}) {
  const meta = READING_STATUS_META[status];

  const toneClasses: Record<ReadingStatus, string> = {
    LECTUM: "border-bronze/60 text-bronze bg-bronze-dim",
    IN_LECTIONE: "border-carmine text-carmine-ink bg-carmine/15",
    DESIDERATUM: "border-iron-strong text-ink-muted bg-surface",
    RELICTUM: "border-iron text-ink-faint bg-sunken",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-rubric",
        toneClasses[status],
        className
      )}
      title={`${meta.latin} — ${meta.label}`}
    >
      <span className="font-semibold">{meta.latin}</span>
      {!compact && (
        <>
          <span className="opacity-45">·</span>
          <span className="tracking-normal font-sans text-[11px] normal-case">{meta.shortLabel}</span>
        </>
      )}
    </span>
  );
}

/**
 * Roman numeral verdict display (I — V).
 */
export function RomanRatingBadge({ rating }: { rating: number | null }) {
  if (!rating || rating < 1) return null;
  return (
    <span
      className="inline-flex items-center gap-1 border border-bronze/40 bg-bronze-dim px-1.5 py-0.5 font-lapidary text-xs tracking-widest text-bronze-bright"
      title={`Оценка: ${toRoman(rating)} из V`}
    >
      {toRoman(rating)}
    </span>
  );
}
