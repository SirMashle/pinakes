import { z } from "zod";
import { BOOK_SOURCES, MARGINALIA_TYPES, READING_STATUSES } from "@/domain/entities/book";

export const createBookSchema = z.object({
  title: z.string().trim().min(1, "Укажите заглавие фолианта").max(400),
  subtitle: z.string().trim().max(400).nullable().optional(),
  authors: z
    .array(z.string().trim().min(1).max(200))
    .min(1, "Укажите хотя бы одного автора")
    .max(12),
  description: z.string().trim().max(8000).nullable().optional(),
  publisher: z.string().trim().max(240).nullable().optional(),
  publishedYear: z.number().int().min(1).max(2100).nullable().optional(),
  language: z.string().trim().max(16).nullable().optional(),
  pageCount: z.number().int().min(1).max(50000).nullable().optional(),
  currentPage: z.number().int().min(0).max(50000).optional(),
  isbn10: z.string().trim().max(20).nullable().optional(),
  isbn13: z.string().trim().max(20).nullable().optional(),
  coverUrl: z.string().url().max(2000).nullable().optional().or(z.literal("").transform(() => null)),
  subjects: z.array(z.string().trim().min(1).max(120)).max(15).optional(),
  source: z.enum(BOOK_SOURCES).default("manual"),
  externalId: z.string().trim().max(200).nullable().optional(),
  status: z.enum(READING_STATUSES).default("DESIDERATUM"),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  personalVerdict: z.string().trim().max(2000).nullable().optional(),
  codexIds: z.array(z.string().min(1)).max(20).optional(),
});

export type CreateBookInput = z.infer<typeof createBookSchema>;

export const updateBookSchema = z.object({
  title: z.string().trim().min(1).max(400).optional(),
  subtitle: z.string().trim().max(400).nullable().optional(),
  authors: z.array(z.string().trim().min(1).max(200)).min(1).max(12).optional(),
  description: z.string().trim().max(8000).nullable().optional(),
  publisher: z.string().trim().max(240).nullable().optional(),
  publishedYear: z.number().int().min(1).max(2100).nullable().optional(),
  pageCount: z.number().int().min(1).max(50000).nullable().optional(),
  currentPage: z.number().int().min(0).max(50000).optional(),
  isbn13: z.string().trim().max(20).nullable().optional(),
  coverUrl: z.string().url().max(2000).nullable().optional().or(z.literal("").transform(() => null)),
  status: z.enum(READING_STATUSES).optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  personalVerdict: z.string().trim().max(2000).nullable().optional(),
  codexIds: z.array(z.string().min(1)).max(20).optional(),
});

export type UpdateBookInput = z.infer<typeof updateBookSchema>;

export const createMarginaliaSchema = z.object({
  type: z.enum(MARGINALIA_TYPES).default("QUOTE"),
  content: z.string().trim().min(1, "Текст записи не может быть пустым").max(4000),
  pageNumber: z.number().int().min(1).max(50000).nullable().optional(),
  chapter: z.string().trim().max(160).nullable().optional(),
});

export type CreateMarginaliaInput = z.infer<typeof createMarginaliaSchema>;

export const createCodexSchema = z.object({
  title: z.string().trim().min(1, "Укажите наименование свода").max(120),
  latinSubtitle: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

export type CreateCodexInput = z.infer<typeof createCodexSchema>;

export const importArchiveSchema = z.object({
  version: z.string().optional(),
  codices: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        latinSubtitle: z.string().nullable().optional(),
        description: z.string().nullable().optional(),
      })
    )
    .optional(),
  books: z.array(
    createBookSchema.extend({
      marginalia: z.array(createMarginaliaSchema).optional(),
    })
  ),
});

export type ImportArchiveInput = z.infer<typeof importArchiveSchema>;
