"use client";

import React from "react";
import { Archive, Feather, Moon, Plus, Sun } from "lucide-react";
import type { LibrarySummary } from "@/domain/entities/book";
import { toRoman } from "@/domain/value-objects/roman";
import { useArchiveEnvironment } from "@/presentation/telegram/telegram-provider";
import { PinakesSeal } from "@/presentation/components/ornaments/engravings";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/presentation/components/ui/tooltip";

interface HeaderArchProps {
  summary: LibrarySummary | undefined;
  custodianDisplayName?: string;
  onOpenSearch: () => void;
  onOpenArchiveModal: () => void;
}

export function HeaderArch({
  summary,
  custodianDisplayName,
  onOpenSearch,
  onOpenArchiveModal,
}: HeaderArchProps) {
  const { platformLabel, theme, toggleTheme, haptic, custodianName } = useArchiveEnvironment();

  const resolvedCustodian = custodianName || custodianDisplayName || "Хранитель Архива";

  return (
    <header className="border-b border-iron bg-surface/90">
      {/* Top Inscription Strip */}
      <div className="border-b border-iron bg-sunken/80 px-4 py-1.5">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
          <div className="flex items-center gap-2 truncate">
            <span className="text-bronze">ΠΙΝΑΚΕΣ</span>
            <span>·</span>
            <span className="truncate">{platformLabel}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-ink-muted">
              EX LIBRIS: {resolvedCustodian}
            </span>
            {summary && (
              <span className="text-bronze">
                {summary.totalPagesRead.toLocaleString("ru-RU")} СТР. · {summary.totalMarginalia} МАРГИН.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Monumental Bar */}
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <PinakesSeal className="h-12 w-11" />
            <div>
              <div className="flex items-baseline gap-3">
                <h1 className="font-lapidary text-3xl tracking-[0.18em] text-ink sm:text-4xl">
                  PINAKES
                </h1>
                <span className="hidden font-serif text-sm italic text-bronze sm:inline">
                  Таблицы Каллимаха
                </span>
              </div>
              <p className="mt-0.5 font-mono text-[11px] uppercase tracking-rubric text-ink-muted">
                Свод прочитанных и разыскиваемых фолиантов
              </p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                haptic("light");
                onOpenSearch();
              }}
              className="inline-flex h-10 flex-1 sm:flex-initial items-center justify-center gap-2.5 border border-bronze bg-bronze-dim px-4 font-mono text-xs uppercase tracking-rubric text-bronze-bright transition-colors hover:bg-bronze hover:text-canvas"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Внести фолиант</span>
            </button>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => {
                    haptic("selection");
                    onOpenArchiveModal();
                  }}
                  className="inline-flex h-10 items-center justify-center gap-2 border border-iron bg-elevated px-3.5 font-mono text-xs uppercase tracking-rubric text-ink-muted transition-colors hover:border-bronze/60 hover:text-ink"
                  aria-label="Экспорт и импорт архива"
                >
                  <Archive className="h-3.5 w-3.5 text-bronze" strokeWidth={1.4} />
                  <span className="hidden sm:inline">Реестр</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>Экспорт и импорт архива (JSON / CSV)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => {
                    haptic("selection");
                    toggleTheme();
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center border border-iron bg-elevated text-ink-muted transition-colors hover:border-bronze/60 hover:text-ink"
                  aria-label="Переключить материал поверхности"
                >
                  {theme === "obsidian" ? (
                    <Sun className="h-4 w-4 text-bronze" strokeWidth={1.4} />
                  ) : (
                    <Moon className="h-4 w-4 text-bronze" strokeWidth={1.4} />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {theme === "obsidian" ? "Светлый пергамент (Vellum)" : "Ночной обсидиан (Obsidian)"}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Lapidary Ledger Summary */}
        <div className="mt-5 grid grid-cols-2 border border-iron bg-sunken/60 sm:grid-cols-4">
          <LedgerCell
            latin="SUMMA LIBRORUM"
            label="Всего в своде"
            count={summary?.total ?? 0}
          />
          <LedgerCell
            latin="LECTUM"
            label="Прочитано"
            count={summary?.byStatus.LECTUM ?? 0}
            accent="bronze"
          />
          <LedgerCell
            latin="IN LECTIONE"
            label="Читаю сейчас"
            count={summary?.byStatus.IN_LECTIONE ?? 0}
            accent="carmine"
          />
          <LedgerCell
            latin="DESIDERATUM"
            label="Хочу прочитать"
            count={summary?.byStatus.DESIDERATUM ?? 0}
            hideRightBorder
          />
        </div>
      </div>
    </header>
  );
}

function LedgerCell({
  latin,
  label,
  count,
  accent,
  hideRightBorder = false,
}: {
  latin: string;
  label: string;
  count: number;
  accent?: "bronze" | "carmine";
  hideRightBorder?: boolean;
}) {
  return (
    <div
      className={`flex flex-col justify-between border-b border-r border-iron px-3.5 py-2.5 sm:border-b-0 ${
        hideRightBorder ? "sm:border-r-0" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] uppercase tracking-inscription text-ink-faint">
          {latin}
        </span>
        {count > 0 && count < 4000 && (
          <span className="font-lapidary text-[11px] tracking-widest text-bronze/80">
            {toRoman(count)}
          </span>
        )}
      </div>
      <div className="mt-1 flex items-baseline justify-between">
        <span className="text-xs text-ink-muted">{label}</span>
        <span
          className={`font-lapidary text-xl leading-none ${
            accent === "bronze"
              ? "text-bronze-bright"
              : accent === "carmine"
                ? "text-carmine-ink"
                : "text-ink"
          }`}
        >
          {count}
        </span>
      </div>
    </div>
  );
}
