import { describe, expect, it } from "vitest";
import {
  formatIsbnDisplay,
  isbn10ToIsbn13,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbnCandidates,
} from "@/domain/value-objects/isbn";

describe("ISBN Value Object", () => {
  it("validates ISBN-10 including X check digit", () => {
    expect(isValidIsbn10("0-306-40615-2")).toBe(true);
    expect(isValidIsbn10("080442957X")).toBe(true);
    expect(isValidIsbn10("0-306-40615-9")).toBe(false);
  });

  it("validates ISBN-13 EAN checksum", () => {
    expect(isValidIsbn13("978-5-17-106154-8")).toBe(true);
    expect(isValidIsbn13("9785020126817")).toBe(true);
    expect(isValidIsbn13("9785020126810")).toBe(false);
  });

  it("converts valid ISBN-10 into canonical ISBN-13", () => {
    expect(isbn10ToIsbn13("0-306-40615-2")).toBe("9780306406157");
  });

  it("normalizes mixed candidate arrays and formats display strings", () => {
    const pair = normalizeIsbnCandidates(["invalid", "0-306-40615-2"]);
    expect(pair.isbn10).toBe("0306406152");
    expect(pair.isbn13).toBe("9780306406157");
    expect(formatIsbnDisplay(pair.isbn13, pair.isbn10)).toBe("978-0-30640-615-7");
  });
});
