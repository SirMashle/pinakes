"use client";

import React, { useState } from "react";
import { FolderPlus, Trash2 } from "lucide-react";
import type { CodexEntity } from "@/domain/entities/book";
import { useCreateCodexMutation, useDeleteCodexMutation } from "@/presentation/hooks/use-library";
import { useArchiveEnvironment } from "@/presentation/telegram/telegram-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/presentation/components/ui/dialog";
import { useArchiveNotice } from "@/presentation/components/ui/toast";
import { cn } from "@/presentation/lib/utils";

interface CodicesBarProps {
  codices: CodexEntity[];
  activeCodexId: string | null;
  onSelectCodex: (id: string | null) => void;
}

export function CodicesBar({ codices, activeCodexId, onSelectCodex }: CodicesBarProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [latinSubtitle, setLatinSubtitle] = useState("");
  const [description, setDescription] = useState("");

  const { haptic } = useArchiveEnvironment();
  const { notify } = useArchiveNotice();
  const createCodex = useCreateCodexMutation();
  const deleteCodex = useDeleteCodexMutation();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await createCodex.mutateAsync({
        title: title.trim(),
        latinSubtitle: latinSubtitle.trim() || null,
        description: description.trim() || null,
      });
      haptic("success");
      notify({
        title: "Новая таблица учреждена",
        detail: `Свод «${title.trim()}» добавлен в структуру архива`,
      });
      setTitle("");
      setLatinSubtitle("");
      setDescription("");
      setDialogOpen(false);
    } catch (err) {
      notify({
        title: "Не удалось создать свод",
        detail: err instanceof Error ? err.message : "Ошибка",
        tone: "carmine",
      });
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 border-b border-iron bg-sunken/40 px-4 py-2.5 sm:px-6">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="shrink-0 font-mono text-[10px] uppercase tracking-inscription text-ink-faint mr-1">
          Своды:
        </span>

        <button
          type="button"
          onClick={() => {
            haptic("selection");
            onSelectCodex(null);
          }}
          className={cn(
            "shrink-0 border px-2.5 py-1 font-mono text-[11px] transition-colors",
            activeCodexId === null
              ? "border-bronze bg-bronze-dim text-bronze-bright"
              : "border-iron bg-surface text-ink-muted hover:border-iron-strong hover:text-ink"
          )}
        >
          Все таблицы
        </button>

        {codices.map((codex) => {
          const active = activeCodexId === codex.id;
          return (
            <button
              key={codex.id}
              type="button"
              onClick={() => {
                haptic("selection");
                onSelectCodex(active ? null : codex.id);
              }}
              className={cn(
                "group shrink-0 inline-flex items-center gap-2 border px-2.5 py-1 text-xs transition-colors",
                active
                  ? "border-bronze bg-bronze-dim text-bronze-bright"
                  : "border-iron bg-surface text-ink-muted hover:border-iron-strong hover:text-ink"
              )}
            >
              <span className="font-serif text-[13px] tracking-wide">{codex.title}</span>
              <span className="font-mono text-[10px] opacity-65">[{codex.bookCount}]</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setDialogOpen(true)}
        className="inline-flex shrink-0 items-center gap-1.5 border border-iron bg-surface px-2.5 py-1 font-mono text-[10px] uppercase tracking-rubric text-ink-muted transition-colors hover:border-bronze hover:text-bronze-bright"
      >
        <FolderPlus className="h-3.5 w-3.5 text-bronze" strokeWidth={1.4} />
        <span className="hidden sm:inline">Своды</span>
      </button>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Таблицы и Тематические Своды</DialogTitle>
            <DialogDescription>CODICES · КЛАССИФИКАЦИЯ БИБЛИОТЕКИ</DialogDescription>
          </DialogHeader>

          <div className="overflow-y-auto p-5 space-y-5">
            {codices.length > 0 && (
              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
                  Действующие таблицы
                </p>
                <div className="divide-y divide-iron border border-iron bg-sunken/50">
                  {codices.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-serif text-base text-ink">{c.title}</span>
                          {c.latinSubtitle && (
                            <span className="font-mono text-[10px] uppercase tracking-wider text-bronze">
                              {c.latinSubtitle}
                            </span>
                          )}
                        </div>
                        {c.description && (
                          <p className="truncate text-xs text-ink-muted">{c.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] text-ink-faint">
                          {c.bookCount} том.
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            if (activeCodexId === c.id) onSelectCodex(null);
                            await deleteCodex.mutateAsync(c.id);
                            notify({ title: `Свод «${c.title}» упразднён` });
                          }}
                          className="p-1 text-ink-faint transition-colors hover:text-carmine-ink"
                          aria-label={`Удалить свод ${c.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3 border-t border-iron pt-4">
              <p className="font-mono text-[10px] uppercase tracking-inscription text-bronze">
                Учредить новый свод
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Наименование *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Поздняя античность"
                    className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                    Латинская рубрика
                  </label>
                  <input
                    type="text"
                    value={latinSubtitle}
                    onChange={(e) => setLatinSubtitle(e.target.value)}
                    placeholder="ANTIQUITAS TARDA"
                    className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs uppercase text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-rubric text-ink-muted">
                  Примечание к таблице
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Источники III–VI веков, патристика, неоплатонизм"
                  className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                />
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={createCodex.isPending}
                  className="border border-bronze bg-bronze-dim px-4 py-2 font-mono text-xs uppercase tracking-rubric text-bronze-bright transition-colors hover:bg-bronze hover:text-canvas disabled:opacity-50"
                >
                  {createCodex.isPending ? "Запись..." : "Учредить таблицу"}
                </button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
