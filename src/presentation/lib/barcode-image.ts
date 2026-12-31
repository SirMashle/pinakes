import type { DecodeHintType as ZxingDecodeHintType } from "@zxing/library";
import { normalizeScannedIsbn } from "./isbn-scanner";

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorCtor = (new (opts: { formats: string[] }) => BarcodeDetectorLike) & {
  getSupportedFormats?: () => Promise<string[]>;
};

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // fall through to HTMLImageElement
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("image decode failed"));
      element.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function tryNativeDetector(image: LoadedImage): Promise<string | null> {
  const DetectorCtor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
    .BarcodeDetector;
  if (!DetectorCtor) return null;

  try {
    const supported = await DetectorCtor.getSupportedFormats?.();
    if (supported && !supported.includes("ean_13")) return null;
    const detector = new DetectorCtor({ formats: ["ean_13"] });
    const codes = await detector.detect(image.source);
    for (const code of codes) {
      const normalized = code.rawValue ? normalizeScannedIsbn(code.rawValue) : null;
      if (normalized) return normalized;
    }
  } catch {
    // native detector failed — ZXing pass below will handle it
  }
  return null;
}

async function decodeWithZxing(
  image: LoadedImage,
  maxDimension: number,
  rotation: 0 | 90 | 270
): Promise<string | null> {
  const {
    BarcodeFormat,
    BinaryBitmap,
    DecodeHintType,
    HybridBinarizer,
    MultiFormatReader,
    RGBLuminanceSource,
  } = await import("@zxing/library");

  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const baseW = Math.max(1, Math.round(image.width * scale));
  const baseH = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  if (rotation === 0) {
    canvas.width = baseW;
    canvas.height = baseH;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image.source, 0, 0, baseW, baseH);
  } else {
    canvas.width = baseH;
    canvas.height = baseW;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rotation === 90 ? Math.PI / 2 : -Math.PI / 2);
    ctx.drawImage(image.source, -baseW / 2, -baseH / 2, baseW, baseH);
    ctx.restore();
  }

  const width = canvas.width;
  const height = canvas.height;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const size = width * height;
  const luminance = new Uint8ClampedArray(size);
  for (let i = 0, p = 0; i < size; i++, p += 4) {
    const r = pixels[p] ?? 0;
    const g = pixels[p + 1] ?? 0;
    const b = pixels[p + 2] ?? 0;
    luminance[i] = (r * 77 + g * 150 + b * 29) >> 8;
  }

  const source = new RGBLuminanceSource(luminance, width, height);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  const hints = new Map<number, boolean | number[]>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);

  const reader = new MultiFormatReader();
  reader.setHints(hints as unknown as Map<ZxingDecodeHintType, unknown>);
  try {
    const result = reader.decodeWithState(bitmap);
    return result ? normalizeScannedIsbn(result.getText()) : null;
  } catch {
    return null;
  } finally {
    reader.reset();
  }
}

export interface DecodedBarcodeImage {
  isbn: string | null;
  width: number;
  height: number;
}

/**
 * Decodes an ISBN-13 (EAN-13) from a full-resolution photo taken with the
 * phone's native camera. Tries the native BarcodeDetector first, then ZXing
 * on the still image (including rotated and higher-resolution passes).
 */
export async function decodeIsbnFromImageFile(file: File): Promise<DecodedBarcodeImage> {
  const image = await loadImage(file);
  const dimensions = { width: image.width, height: image.height };
  try {
    const native = await tryNativeDetector(image);
    if (native) return { isbn: native, ...dimensions };

    const attempts: Array<{ maxDimension: number; rotation: 0 | 90 | 270 }> = [
      { maxDimension: 1600, rotation: 0 },
      { maxDimension: 2200, rotation: 0 },
      { maxDimension: 1600, rotation: 90 },
      { maxDimension: 1600, rotation: 270 },
    ];

    for (const attempt of attempts) {
      const isbn = await decodeWithZxing(image, attempt.maxDimension, attempt.rotation);
      if (isbn) return { isbn, ...dimensions };
    }
    return { isbn: null, ...dimensions };
  } finally {
    image.release();
  }
}
