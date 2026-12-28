const ROMAN_NUMERAL_TABLE: ReadonlyArray<readonly [number, string]> = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function toRoman(num: number): string {
  if (!Number.isFinite(num) || num <= 0 || num >= 4000) {
    return String(Math.trunc(num));
  }
  let remaining = Math.trunc(num);
  let out = "";
  for (const [value, glyph] of ROMAN_NUMERAL_TABLE) {
    while (remaining >= value) {
      out += glyph;
      remaining -= value;
    }
  }
  return out;
}

export function formatCatalogIndex(catalogNumber: number): string {
  const padded = String(catalogNumber).padStart(4, "0");
  return `TAB. ${toRoman(catalogNumber)} · № ${padded}`;
}

export function formatAnno(year: number | null | undefined): string | null {
  if (!year || year <= 0) return null;
  if (year <= 3999) {
    return `${year} (${toRoman(year)})`;
  }
  return String(year);
}
