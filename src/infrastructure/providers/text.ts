const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  quot: '"',
  apos: "'",
  amp: "&",
  lt: "<",
  gt: ">",
  laquo: "«",
  raquo: "»",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  copy: "©",
  reg: "®",
  deg: "°",
  bull: "•",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  shy: "",
};

/**
 * Decodes HTML named/numeric entities and strips invalid control/null entities
 * commonly returned by book catalogs (e.g. Apple Books `&#x0;` separators).
 */
export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, code: string) => {
    if (code.startsWith("#")) {
      const isHex = code[1]?.toLowerCase() === "x";
      const num = Number.parseInt(isHex ? code.slice(2) : code.slice(1), isHex ? 16 : 10);
      if (!Number.isFinite(num) || num <= 0) return "";
      try {
        return String.fromCodePoint(num);
      } catch {
        return "";
      }
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

export function containsCyrillic(value: string): boolean {
  return /[а-яё]/i.test(value);
}

export function stripHtmlToText(input?: string | null, maxLength = 3000): string | null {
  if (!input) return null;
  const cleaned = decodeHtmlEntities(
    input.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")
  )
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLength) : null;
}
