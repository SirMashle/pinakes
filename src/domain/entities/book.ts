export const READING_STATUSES = [
  "DESIDERATUM",
  "IN_LECTIONE",
  "LECTUM",
  "RELICTUM",
] as const;

export type ReadingStatus = (typeof READING_STATUSES)[number];

export interface ReadingStatusDescriptor {
  code: ReadingStatus;
  latin: string;
  label: string;
  shortLabel: string;
  description: string;
}

export const READING_STATUS_META: Record<ReadingStatus, ReadingStatusDescriptor> = {
  DESIDERATUM: {
    code: "DESIDERATUM",
    latin: "DESIDERATUM",
    label: "Хочу прочитать",
    shortLabel: "К прочтению",
    description: "Разыскиваемые и ожидающие своего часа труды",
  },
  IN_LECTIONE: {
    code: "IN_LECTIONE",
    latin: "IN LECTIONE",
    label: "Читаю сейчас",
    shortLabel: "На пюпитре",
    description: "Фолианты, раскрытые на пюпитре в настоящий момент",
  },
  LECTUM: {
    code: "LECTUM",
    latin: "LECTUM",
    label: "Прочитано",
    shortLabel: "Прочитано",
    description: "Завершённые и занесённые в постоянный свод книги",
  },
  RELICTUM: {
    code: "RELICTUM",
    latin: "RELICTUM",
    label: "Отложено",
    shortLabel: "В хранилище",
    description: "Чтение приостановлено до особого распоряжения",
  },
};

export const BOOK_SOURCES = [
  "fantlab",
  "ast",
  "rsl",
  "open_library",
  "google_books",
  "apple_books",
  "internet_archive",
  "crossref",
  "gutendex",
  "manual",
] as const;

export type BookSource = (typeof BOOK_SOURCES)[number];

export const SOURCE_LABELS: Record<BookSource, string> = {
  fantlab: "FantLab",
  ast: "Издательство АСТ",
  rsl: "РГБ",
  open_library: "Open Library",
  google_books: "Google Books",
  crossref: "Crossref",
  apple_books: "Books Catalog",
  internet_archive: "Internet Archive",
  gutendex: "Gutenberg",
  manual: "Скрипторий",
};

export const MARGINALIA_TYPES = ["QUOTE", "NOTE"] as const;
export type MarginaliaType = (typeof MARGINALIA_TYPES)[number];

export interface MarginaliaEntity {
  id: string;
  bookId: string;
  type: MarginaliaType;
  content: string;
  pageNumber: number | null;
  chapter: string | null;
  createdAt: string;
}

export interface CodexEntity {
  id: string;
  ownerId: string;
  title: string;
  latinSubtitle: string | null;
  description: string | null;
  bookCount: number;
  createdAt: string;
}

export interface BookEntity {
  id: string;
  ownerId: string;
  catalogNumber: number;
  title: string;
  subtitle: string | null;
  authors: string[];
  description: string | null;
  publisher: string | null;
  publishedYear: number | null;
  language: string | null;
  pageCount: number | null;
  currentPage: number;
  isbn10: string | null;
  isbn13: string | null;
  coverUrl: string | null;
  subjects: string[];
  source: BookSource;
  externalId: string | null;
  status: ReadingStatus;
  rating: number | null; // 1..5 (Roman I..V)
  personalVerdict: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  codexIds: string[];
  marginaliaCount: number;
}

export interface LibrarySummary {
  total: number;
  byStatus: Record<ReadingStatus, number>;
  totalPagesRead: number;
  totalMarginalia: number;
  averageRating: number | null;
}
