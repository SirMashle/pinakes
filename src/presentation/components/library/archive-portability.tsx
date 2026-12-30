"use client";

import React, { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Upload } from "lucide-react";
import { useArchiveEnvironment } from "@/presentation/telegram/telegram-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/presentation/components/ui/dialog";
import { useArchiveNotice } from "@/presentation/components/ui/toast";

interface ArchivePortabilityProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ArchivePortability({ open, onOpenChange }: ArchivePortabilityProps) {
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const qc = useQueryClient();
  const { initData, haptic } = useArchiveEnvironment();
  const { notify } = useArchiveNotice();

  const triggerDownload = async (format: "json" | "csv") => {
    try {
      const headers = new Headers();
      if (initData) headers.set("x-telegram-init-data", initData);
      const res = await fetch(`/api/archive?format=${format}`, { headers });
      if (!res.ok) throw new Error("Не удалось сформировать слепок архива");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `pinakes-archive-${stamp}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      haptic("success");
      notify({
        title: `Слепок архива выгружен (${format.toUpperCase()})`,
      });
    } catch (err) {
      notify({
        title: "Ошибка экспорта",
        detail: err instanceof Error ? err.message : "Сбой",
        tone: "carmine",
      });
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const headers = new Headers({ "Content-Type": "application/json" });
      if (initData) headers.set("x-telegram-init-data", initData);

      const res = await fetch("/api/archive", {
        method: "POST",
        headers,
        body: JSON.stringify(parsed),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.detail || "Нарушена структура архивного JSON");
      }
      await qc.invalidateQueries({ queryKey: ["library"] });
      haptic("success");
      notify({
        title: "Архив успешно интегрирован",
        detail: `Добавлено томов: ${payload.imported}, пропущено дубликатов: ${payload.skipped}`,
      });
      onOpenChange(false);
    } catch (err) {
      haptic("error");
      notify({
        title: "Ошибка импорта архива",
        detail: err instanceof Error ? err.message : "Проверьте формат файла JSON",
        tone: "carmine",
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Экспорт и импорт</DialogTitle>
          <DialogDescription>РЕЗЕРВНАЯ КОПИЯ АРХИВА</DialogDescription>
        </DialogHeader>

        <div className="p-4 space-y-4 sm:p-5 safe-bottom">
          <div className="space-y-2.5">
            <p className="font-mono text-[10px] uppercase tracking-rubric text-bronze">Скачать</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => triggerDownload("json")}
                className="inline-flex items-center justify-center gap-2 border border-bronze bg-bronze-dim px-4 py-2.5 font-mono text-xs uppercase tracking-rubric text-bronze-bright transition-colors hover:bg-bronze hover:text-canvas"
              >
                <Download className="h-3.5 w-3.5" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={() => triggerDownload("csv")}
                className="inline-flex items-center justify-center gap-2 border border-iron bg-elevated px-4 py-2.5 font-mono text-xs uppercase tracking-rubric text-ink hover:border-bronze"
              >
                <Download className="h-3.5 w-3.5 text-bronze" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-iron pt-4">
            <p className="font-mono text-[10px] uppercase tracking-rubric text-ink-faint">Импорт JSON</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileImport}
              className="hidden"
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex w-full items-center justify-center gap-2 border border-iron-strong bg-sunken px-4 py-2.5 font-mono text-xs uppercase tracking-rubric text-ink transition-colors hover:border-bronze disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-bronze" />
              <span>{importing ? "Загрузка…" : "Выбрать файл"}</span>
            </button>
            <p className="font-mono text-[10px] text-ink-faint">Дубликаты по ISBN пропускаются.</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
