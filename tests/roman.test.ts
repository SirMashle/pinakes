import { describe, expect, it } from "vitest";
import { formatAnno, formatCatalogIndex, toRoman } from "@/domain/value-objects/roman";

describe("Roman Numeral Formatter", () => {
  it("converts classical numbers accurately", () => {
    expect(toRoman(1)).toBe("I");
    expect(toRoman(4)).toBe("IV");
    expect(toRoman(9)).toBe("IX");
    expect(toRoman(42)).toBe("XLII");
    expect(toRoman(1985)).toBe("MCMLXXXV");
    expect(toRoman(2026)).toBe("MMXXVI");
  });

  it("formats catalog index and publication years", () => {
    expect(formatCatalogIndex(4)).toBe("TAB. IV · № 0004");
    expect(formatAnno(1961)).toBe("1961 (MCMLXI)");
    expect(formatAnno(null)).toBeNull();
  });
});
