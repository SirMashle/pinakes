import { describe, expect, it } from "vitest";
import {
  normalizeScannedIsbn,
  ScanConsensus,
} from "@/presentation/lib/isbn-scanner";

describe("ISBN barcode scanner helpers", () => {
  it("accepts valid ISBN-13 barcodes and rejects checksum errors / non-book EANs", () => {
    expect(normalizeScannedIsbn("9785171330187")).toBe("9785171330187");
    expect(normalizeScannedIsbn("978-5-17-133018-7")).toBe("9785171330187");
    expect(normalizeScannedIsbn("9785171330180")).toBeNull(); // wrong check digit
    expect(normalizeScannedIsbn("4006381333931")).toBeNull(); // EAN-13, not ISBN
    expect(normalizeScannedIsbn("")).toBeNull();
  });

  it("requires three identical valid reads in a row before accepting", () => {
    const consensus = new ScanConsensus(3);
    expect(consensus.push("bad")).toBeNull();
    expect(consensus.push("9785171330187")?.accepted).toBe(false);
    expect(consensus.push("9785171330187")?.streak).toBe(2);
    expect(consensus.push("9785171330187")?.accepted).toBe(true);
  });

  it("resets the streak when a different barcode is decoded", () => {
    const consensus = new ScanConsensus(3);
    consensus.push("9785171330187");
    consensus.push("9785171330187");
    const switched = consensus.push("9785170983438");
    expect(switched?.streak).toBe(1);
    expect(switched?.accepted).toBe(false);
    consensus.reset();
    expect(consensus.push("9785171330187")?.streak).toBe(1);
  });
});
