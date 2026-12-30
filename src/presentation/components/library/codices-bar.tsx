"use client";

import React, { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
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
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { haptic } = useArchiveEnvironment();
  const { notify } = useArchiveNotice();
  const createCodex = useCreateCodexMutation();
  const deleteCodex = useDeleteCodexMutation();

  const handleDelete = async (codex: CodexEntity) => {
    if (deletingId) return;
    setDeletingId(codex.id);
    try {
      if (activeCodexId === codex.id) {
        onSelectCodex(null);
      }
      await deleteCodex.mutateAsync(codex.id);
      haptic("warning");
      notify({ title: "Свод удалён", detail: `«${codex.title}»` });
    } catch (err) {
      notify({
        title: "Не удалось удалить свод",
        detail: err instanceof Error ? err.message : "Ошибка",
        tone: "carmine",
      });
    } finally {
      setDeletingId(null);
    }
  };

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
      notify({ title: "Свод создан", detail: `«${title.trim()}»` });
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
        <span className="mr-1 shrink-0 font-mono text-[10px] uppercase tracking-rubric text-ink-faint">
          Своды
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
          Все
        </button>

        {codices.map((codex) => {
          const active = activeCodexId === codex.id;
          const busy = deletingId === codex.id;
          return (
            <div
              key={codex.id}
              className={cn(
                "inline-flex shrink-0 items-stretch border transition-colors",
                active
                  ? "border-bronze bg-bronze-dim text-bronze-bright"
                  : "border-iron bg-surface text-ink-muted"
              )}
            >
              <button
                type="button"
                onClick={() => {
                  haptic("selection");
                  onSelectCodex(active ? null : codex.id);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 font-serif text-[13px] tracking-wide hover:text-ink"
              >
                <span>{codex.title}</span>
                <span className="font-mono text-[10px] opacity-60">{codex.bookCount}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(codex)}
                aria-label={`Удалить свод ${codex.title}`}
                title="Удалить свод"
                className={cn(
                  "inline-flex w-7 items-center justify-center border-l transition-colors",
                  active
                    ? "border-bronze/50 text-bronze-bright hover:bg-carmine hover:text-white"
                    : "border-iron text-ink-faint hover:bg-carmine hover:text-white"
                )}
              >
                {busy ? (
                  <span className="font-mono text-[10px]">…</span>
                ) : (
                  <X className="h-3 w-3" strokeWidth={1.7} />
                )}
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setDialogOpen(true)}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center border border-iron bg-surface text-ink-muted transition-colors hover:border-bronze hover:text-bronze-bright"
        aria-label="Управление сводами"
        title="Управление сводами"
      >
        <Plus className="h-3.5 w-3.5 text-bronze" strokeWidth={1.5} />
      </button>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Своды</DialogTitle>
            <DialogDescription className="text-[10px]">Тематические подборки</DialogDescription>
          </DialogHeader>

          <div className="overflow-y-auto p-4 space-y-4 safe-bottom sm:p-5">
            {codices.length > 0 ? (
              <div className="divide-y divide-iron border border-iron bg-sunken/40">
                {codices.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-serif text-sm text-ink">{c.title}</p>
                      <p className="truncate font-mono text-[10px] text-ink-faint">
                        {c.bookCount} кн.{c.latinSubtitle ? ` · ${c.latinSubtitle}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === c.id}
                      onClick={() => void handleDelete(c)}
                      aria-label={`Удалить свод ${c.title}`}
                      className="inline-flex shrink-0 items-center gap-1.5 border border-iron px-2 py-1 font-mono text-[10px] uppercase tracking-rubric text-ink-muted transition-colors hover:border-carmine hover:text-carmine-ink disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{deletingId === c.id ? "…" : "Удалить"}</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-mono text-[11px] text-ink-faint">Сводов пока нет</p>
            )}

            <form onSubmit={handleCreate} className="space-y-3 border-t border-iron pt-4">
              <p className="font-mono text-[10px] uppercase tracking-rubric text-bronze">
                Новый свод
              </p>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Название"
                className="h-10 w-full border border-iron bg-sunken px-3 text-base text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none sm:h-9 sm:text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={latinSubtitle}
                  onChange={(e) => setLatinSubtitle(e.target.value)}
                  placeholder="Латынь"
                  className="h-9 w-full border border-iron bg-sunken px-3 font-mono text-xs uppercase text-ink placeholder:normal-case placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Заметка"
                  className="h-9 w-full border border-iron bg-sunken px-3 text-sm text-ink placeholder:text-ink-faint focus:border-bronze focus:outline-none"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={createCodex.isPending}
                  className="border border-bronze bg-bronze-dim px-4 py-2 font-mono text-xs uppercase tracking-rubric text-bronze-bright transition-colors hover:bg-bronze hover:text-canvas disabled:opacity-50"
                >
                  {createCodex.isPending ? "…" : "Создать"}
                </button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
