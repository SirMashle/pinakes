/**
 * ISBN-10 / ISBN-13 normalization, checksum validation, and canonical conversion.
 */

export function cleanIsbn(raw: string): string {
  return raw.replace(/[^0-9xX]/g, "").toUpperCase();
}

export function isValidIsbn10(raw: string): boolean {
  const cleaned = cleanIsbn(raw);
  if (!/^[0-9]{9}[0-9X]$/.test(cleaned)) {
    return false;
  }
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += (10 - i) * Number(cleaned[i]);
  }
  const last = cleaned[9] === "X" ? 10 : Number(cleaned[9]);
  sum += last;
  return sum % 11 === 0;
}

export function isValidIsbn13(raw: string): boolean {
  const cleaned = cleanIsbn(raw);
  if (!/^(978|979)[0-9]{10}$/.test(cleaned)) {
    return false;
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(cleaned[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(cleaned[12]);
}

export function isbn10ToIsbn13(raw10: string): string | null {
  const cleaned = cleanIsbn(raw10);
  if (!isValidIsbn10(cleaned)) {
    return null;
  }
  const stem = "978" + cleaned.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(stem[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${stem}${check}`;
}

export interface NormalizedIsbnPair {
  isbn10: string | null;
  isbn13: string | null;
}

export function normalizeIsbnCandidates(candidates: Array<string | null | undefined>): NormalizedIsbnPair {
  let isbn10: string | null = null;
  let isbn13: string | null = null;

  for (const candidate of candidates) {
    if (!candidate) continue;
    const cleaned = cleanIsbn(candidate);
    if (cleaned.length === 13 && isValidIsbn13(cleaned)) {
      isbn13 = isbn13 ?? cleaned;
    } else if (cleaned.length === 10 && isValidIsbn10(cleaned)) {
      isbn10 = isbn10 ?? cleaned;
      if (!isbn13) {
        isbn13 = isbn10ToIsbn13(cleaned);
      }
    }
  }

  return { isbn10, isbn13 };
}

export function formatIsbnDisplay(isbn13?: string | null, isbn10?: string | null): string | null {
  if (isbn13 && isbn13.length === 13) {
    return `${isbn13.slice(0, 3)}-${isbn13.slice(3, 4)}-${isbn13.slice(4, 9)}-${isbn13.slice(9, 12)}-${isbn13.slice(12)}`;
  }
  if (isbn10 && isbn10.length === 10) {
    return `${isbn10.slice(0, 1)}-${isbn10.slice(1, 6)}-${isbn10.slice(6, 9)}-${isbn10.slice(9)}`;
  }
  return isbn13 ?? isbn10 ?? null;
}
