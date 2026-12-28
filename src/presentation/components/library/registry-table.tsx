"use client";

import React from "react";
import { Feather } from "lucide-react";
import type { BookEntity } from "@/domain/entities/book";
import { formatIsbnDisplay } from "@/domain/value-objects/isbn";
import { toRoman } from "@/domain/value-objects/roman";
import { RomanRatingBadge, StatusStamp } from "@/presentation/components/ornaments/engravings";

interface RegistryTableProps {
  books: BookEntity[];
  onInspect: (bookId: string) => void;
}

export function RegistryTable({ books, onInspect }: RegistryTableProps) {
  return (
    <div className="overflow-x-auto border border-iron bg-surface">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-iron bg-sunken/80 font-mono text-[10px] uppercase tracking-inscription text-ink-faint">
            <th className="px-3.5 py-3">Индекс</th>
            <th className="px-3.5 py-3">Заглавие и автор</th>
            <th className="hidden md:table-cell px-3.5 py-3">Издание · ISBN</th>
            <th className="px-3.5 py-3">Статус</th>
            <th className="hidden sm:table-cell px-3.5 py-3 text-right">Листы</th>
            <th className="px-3.5 py-3 text-center">Вердикт</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-iron text-sm">
          {books.map((book) => {
            const isbn = formatIsbnDisplay(book.isbn13, book.isbn10);
            return (
              <tr
                key={book.id}
                onClick={() => onInspect(book.id)}
                className="cursor-pointer transition-colors hover:bg-elevated/80"
              >
                <td className="whitespace-nowrap px-3.5 py-3 font-mono text-xs text-bronze">
                  № {String(book.catalogNumber).padStart(4, "0")}
                  <span className="ml-1.5 hidden lg:inline text-[10px] text-ink-faint">
                    ({toRoman(book.catalogNumber)})
                  </span>
                </td>

                <td className="px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-base font-medium text-ink">
                      {book.title}
                    </span>
                    {book.marginaliaCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-bronze">
                        <Feather className="h-2.5 w-2.5" />
                        {book.marginaliaCount}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ink-muted">{book.authors.join(", ")}</div>
                </td>

                <td className="hidden md:table-cell px-3.5 py-3 font-mono text-xs text-ink-muted">
                  <div>
                    {[book.publisher, book.publishedYear].filter(Boolean).join(", ") || "—"}
                  </div>
                  {isbn && <div className="text-[10px] text-ink-faint">ISBN {isbn}</div>}
                </td>

                <td className="whitespace-nowrap px-3.5 py-3">
                  <StatusStamp status={book.status} compact />
                </td>

                <td className="hidden sm:table-cell whitespace-nowrap px-3.5 py-3 text-right font-mono text-xs text-ink-muted">
                  {book.status === "IN_LECTIONE"
                    ? `${book.currentPage} / ${book.pageCount ?? "?"}`
                    : book.pageCount
                      ? `${book.pageCount} стр.`
                      : "—"}
                </td>

                <td className="whitespace-nowrap px-3.5 py-3 text-center">
                  {book.rating ? (
                    <RomanRatingBadge rating={book.rating} />
                  ) : (
                    <span className="font-mono text-xs text-ink-faint">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
