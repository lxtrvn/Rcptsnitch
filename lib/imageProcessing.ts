export function formatDateTimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function parseExifDateString(raw: string): string | null {
  const m = raw.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
}

function readAscii(view: DataView, start: number, count: number): string {
  let out = '';
  for (let i = 0; i < count && start + i < view.byteLength; i++) {
    const code = view.getUint8(start + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

function scanIfdForDate(
  view: DataView,
  tiffStart: number,
  ifdOffset: number,
  littleEndian: boolean
): string | null {
  if (ifdOffset + 2 > view.byteLength) return null;
  const entries = view.getUint16(ifdOffset, littleEndian);
  let fallbackDate: string | null = null;
  let exifSubIfdOffset: number | null = null;

  for (let i = 0; i < entries; i++) {
    const entryOffset = ifdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    const valueOffset = view.getUint32(entryOffset + 8, littleEndian);

    if (tag === 0x8769) {
      exifSubIfdOffset = tiffStart + valueOffset;
    } else if (tag === 0x0132 && count >= 19) {
      const str = readAscii(view, tiffStart + valueOffset, count);
      fallbackDate = parseExifDateString(str);
    } else if (tag === 0x9003 && count >= 19) {
      const str = readAscii(view, tiffStart + valueOffset, count);
      const exact = parseExifDateString(str);
      if (exact) return exact;
    }
  }

  if (exifSubIfdOffset !== null && exifSubIfdOffset + 2 <= view.byteLength) {
    const subEntries = view.getUint16(exifSubIfdOffset, littleEndian);
    for (let i = 0; i < subEntries; i++) {
      const entryOffset = exifSubIfdOffset + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      const tag = view.getUint16(entryOffset, littleEndian);
      const count = view.getUint32(entryOffset + 4, littleEndian);
      const valueOffset = view.getUint32(entryOffset + 8, littleEndian);
      if ((tag === 0x9003 || tag === 0x9004) && count >= 19) {
        const str = readAscii(view, tiffStart + valueOffset, count);
        const exact = parseExifDateString(str);
        if (exact) return exact;
      }
    }
  }

  return fallbackDate;
}

/**
 * Extracts JPEG EXIF DateTimeOriginal (0x9003) / DateTime (0x0132),
 * falling back to file.lastModified or the current local timestamp.
 */
export async function extractImageTimestamp(file: File): Promise<{
  isoLocal: string;
  source: 'exif' | 'file' | 'now';
}> {
  try {
    const slice = file.slice(0, 131072);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);

    if (view.byteLength > 4 && view.getUint16(0, false) === 0xffd8) {
      let offset = 2;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xffe1) {
          const length = view.getUint16(offset, false);
          if (
            offset + 8 < view.byteLength &&
            view.getUint32(offset + 2, false) === 0x45786966
          ) {
            const tiffStart = offset + 8;
            const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
            const ifd0Offset = view.getUint32(tiffStart + 4, littleEndian);
            const parsed = scanIfdForDate(view, tiffStart, tiffStart + ifd0Offset, littleEndian);
            if (parsed) {
              return { isoLocal: parsed, source: 'exif' };
            }
          }
          offset += length;
        } else if ((marker & 0xff00) !== 0xff00) {
          break;
        } else {
          const segLen = view.getUint16(offset, false);
          offset += segLen;
        }
      }
    }
  } catch {
    // Ignore malformed EXIF and fall back
  }

  if (file.lastModified) {
    return { isoLocal: formatDateTimeLocal(new Date(file.lastModified)), source: 'file' };
  }
  return { isoLocal: formatDateTimeLocal(new Date()), source: 'now' };
}

export interface PreprocessOptions {
  maxWidth?: number;
  mode: 'adaptive' | 'grayscale';
  sensitivity?: number; // 0.05..0.30
}

/**
 * Pure grayscale + Bradley-Roth integral-image adaptive thresholding on raw RGBA pixel data.
 */
export function processGrayscaleAndThreshold(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mode: 'adaptive' | 'grayscale',
  sensitivity = 0.14
): void {
  const totalPixels = width * height;
  const gray = new Uint8Array(totalPixels);

  let minVal = 255;
  let maxVal = 0;
  for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
    const lum = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    gray[p] = lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
  }

  const range = Math.max(1, maxVal - minVal);
  for (let p = 0; p < totalPixels; p++) {
    gray[p] = Math.min(255, Math.max(0, Math.round(((gray[p] - minVal) / range) * 255)));
  }

  if (mode === 'grayscale') {
    for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
      const v = gray[p];
      rgba[i] = v;
      rgba[i + 1] = v;
      rgba[i + 2] = v;
      rgba[i + 3] = 255;
    }
    return;
  }

  const integral = new Int32Array(totalPixels);
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += gray[rowOffset + x];
      integral[rowOffset + x] = y === 0 ? rowSum : integral[(y - 1) * width + x] + rowSum;
    }
  }

  const windowRadius = Math.max(8, Math.round(width / 28));
  const thresholdFactor = 1 - sensitivity;

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - windowRadius);
    const y2 = Math.min(height - 1, y + windowRadius);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - windowRadius);
      const x2 = Math.min(width - 1, x + windowRadius);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);

      const br = integral[y2 * width + x2];
      const tr = y1 > 0 ? integral[(y1 - 1) * width + x2] : 0;
      const bl = x1 > 0 ? integral[y2 * width + (x1 - 1)] : 0;
      const tl = x1 > 0 && y1 > 0 ? integral[(y1 - 1) * width + (x1 - 1)] : 0;
      const sum = br - tr - bl + tl;

      const idx = y * width + x;
      const isDarkText = gray[idx] * count < sum * thresholdFactor;
      const out = isDarkText ? 0 : 255;

      const p = idx * 4;
      rgba[p] = out;
      rgba[p + 1] = out;
      rgba[p + 2] = out;
      rgba[p + 3] = 255;
    }
  }
}

export async function preprocessReceiptImage(
  file: File,
  options: PreprocessOptions = { mode: 'adaptive', sensitivity: 0.14 }
): Promise<HTMLCanvasElement> {
  const maxWidth = options.maxWidth ?? 1200;
  const bitmap = await createImageBitmap(file);

  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Unable to acquire 2D canvas context');

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const imgData = ctx.getImageData(0, 0, width, height);
  processGrayscaleAndThreshold(
    imgData.data,
    width,
    height,
    options.mode,
    options.sensitivity ?? 0.14
  );
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function cropCanvasBottom(
  sourceCanvas: HTMLCanvasElement,
  cropRatioY: number
): HTMLCanvasElement {
  const clamped = Math.min(1, Math.max(0.15, cropRatioY));
  const croppedHeight = Math.max(20, Math.round(sourceCanvas.height * clamped));
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = croppedHeight;

  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Unable to create cropped canvas context');
  ctx.drawImage(
    sourceCanvas,
    0,
    0,
    sourceCanvas.width,
    croppedHeight,
    0,
    0,
    sourceCanvas.width,
    croppedHeight
  );
  return out;
}

/**
 * Generates a realistic synthetic thermal receipt image File on an offscreen canvas
 * so users can test the full preprocessing, privacy-crop, and OCR pipeline immediately.
 */
export async function createSampleThermalReceiptFile(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 980;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Subtle off-white thermal paper gradient
  const grad = ctx.createLinearGradient(0, 0, 760, 980);
  grad.addColorStop(0, '#f3f2ed');
  grad.addColorStop(0.55, '#e7e5de');
  grad.addColorStop(1, '#dcd9d0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 760, 980);

  ctx.fillStyle = '#27272a';
  ctx.textBaseline = 'top';
  ctx.font = 'bold 40px "Courier New", monospace';
  ctx.fillText('KROGER FRESH MARKET', 110, 48);

  ctx.font = '26px "Courier New", monospace';
  ctx.fillText('1420 E COLFAX AVE', 190, 102);
  ctx.fillText('DENVER, CO 80218', 210, 138);
  ctx.fillText('12/04/2026  05:42 PM', 180, 186);

  ctx.fillText('----------------------------------------', 50, 232);

  const lines: Array<[string, string]> = [
    ['001111041660 ORGANIC MILK 1G', '6.49 F'],
    ['001111060903 BROWN EGGS 12CT', '4.79 F'],
    ['HASS AVOCADOS 4CT BAG', '5.99 F'],
    ['SOURDOUGH BOULE LOAF', '4.49 F'],
    ['SPARKLING WATER 12PK', '5.29 T'],
  ];

  let y = 278;
  ctx.font = '28px "Courier New", monospace';
  for (const [desc, price] of lines) {
    ctx.fillText(desc, 52, y);
    ctx.fillText(price, 600, y);
    y += 58;
  }

  ctx.fillText('----------------------------------------', 50, y + 6);
  y += 48;
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.fillText('SUBTOTAL', 52, y);
  ctx.fillText('27.05', 600, y);
  y += 46;
  ctx.fillText('SALES TAX', 52, y);
  ctx.fillText('0.45', 615, y);
  y += 46;
  ctx.fillText('TOTAL', 52, y);
  ctx.fillText('27.50', 600, y);

  // Sensitive bottom block intended to be cropped out by Privacy Crop Slider
  y += 74;
  ctx.font = '24px "Courier New", monospace';
  ctx.fillStyle = '#3f3f46';
  ctx.fillText('VISA TEND ************4829 CHIP', 52, y);
  ctx.fillText('LOYALTY ID: 40098812773', 52, y + 40);
  ctx.fillText('CASHIER: JORDAN M.  REG #04', 52, y + 80);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode sample PNG'))), 'image/png');
  });
  return new File([blob], 'sample-kroger-receipt.png', { type: 'image/png' });
}
