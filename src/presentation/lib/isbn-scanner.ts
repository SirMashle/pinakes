import { cleanIsbn, isValidIsbn13 } from "@/domain/value-objects/isbn";

export const SCAN_CONFIRMATIONS_REQUIRED = 3;

/**
 * Validates a barcode payload as a real ISBN-13 (EAN-13 starting with 978/979
 * and passing the checksum). Single-frame misreads are rejected here.
 */
export function normalizeScannedIsbn(raw: string): string | null {
  const cleaned = cleanIsbn(raw);
  if (!/^(978|979)\d{10}$/.test(cleaned)) {
    return null;
  }
  return isValidIsbn13(cleaned) ? cleaned : null;
}

export interface ScanConsensusResult {
  code: string;
  streak: number;
  required: number;
  accepted: boolean;
}

/**
 * Requires the same valid ISBN-13 to be decoded several times in a row before
 * accepting it. Switching to another code resets the streak, which filters out
 * unstable single-frame misreads from blurry or glary barcodes.
 */
export class ScanConsensus {
  private lastCode: string | null = null;
  private streak = 0;

  constructor(private readonly required: number = SCAN_CONFIRMATIONS_REQUIRED) {}

  push(raw: string): ScanConsensusResult | null {
    const code = normalizeScannedIsbn(raw);
    if (!code) return null;

    if (code === this.lastCode) {
      this.streak += 1;
    } else {
      this.lastCode = code;
      this.streak = 1;
    }

    return {
      code,
      streak: this.streak,
      required: this.required,
      accepted: this.streak >= this.required,
    };
  }

  reset(): void {
    this.lastCode = null;
    this.streak = 0;
  }
}
