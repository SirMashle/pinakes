"use client";

import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ArchiveEnvironmentProvider } from "@/presentation/telegram/telegram-provider";
import { TooltipProvider } from "@/presentation/components/ui/tooltip";
import { ArchiveToastProvider } from "@/presentation/components/ui/toast";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ArchiveEnvironmentProvider>
        <TooltipProvider delayDuration={200}>
          <ArchiveToastProvider>{children}</ArchiveToastProvider>
        </TooltipProvider>
      </ArchiveEnvironmentProvider>
    </QueryClientProvider>
  );
}
