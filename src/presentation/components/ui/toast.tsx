"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { X } from "lucide-react";
import { cn } from "@/presentation/lib/utils";

export interface ArchiveNotice {
  id: string;
  title: string;
  detail?: string;
  tone?: "default" | "carmine";
}

interface NoticeContextValue {
  notify: (opts: Omit<ArchiveNotice, "id">) => void;
}

const NoticeContext = createContext<NoticeContextValue>({
  notify: () => {},
});

export function ArchiveToastProvider({ children }: { children: React.ReactNode }) {
  const [notices, setNotices] = useState<ArchiveNotice[]>([]);

  const notify = useCallback((opts: Omit<ArchiveNotice, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setNotices((prev) => [...prev.slice(-2), { id, ...opts }]);
  }, []);

  const dismiss = useCallback((id: string) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  return (
    <NoticeContext.Provider value={{ notify }}>
      <ToastPrimitive.Provider swipeDirection="right" duration={3800}>
        {children}
        {notices.map((item) => (
          <ToastPrimitive.Root
            key={item.id}
            open={true}
            onOpenChange={(open) => {
              if (!open) dismiss(item.id);
            }}
            className={cn(
              "arch-frame group pointer-events-auto relative flex w-full items-start justify-between gap-3 border bg-elevated px-4 py-3 text-ink shadow-2xl",
              item.tone === "carmine" ? "border-carmine" : "border-bronze/70"
            )}
          >
            <div className="grid gap-0.5">
              <ToastPrimitive.Title className="font-lapidary text-sm tracking-wide text-ink">
                {item.title}
              </ToastPrimitive.Title>
              {item.detail && (
                <ToastPrimitive.Description className="font-mono text-[11px] text-ink-muted">
                  {item.detail}
                </ToastPrimitive.Description>
              )}
            </div>
            <ToastPrimitive.Close
              aria-label="Закрыть уведомление"
              className="text-ink-faint transition-colors hover:text-ink"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.4} />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed bottom-4 right-4 z-[100] flex max-h-screen w-[calc(100%-2rem)] max-w-sm flex-col gap-2 outline-none" />
      </ToastPrimitive.Provider>
    </NoticeContext.Provider>
  );
}

export function useArchiveNotice(): NoticeContextValue {
  return useContext(NoticeContext);
}
