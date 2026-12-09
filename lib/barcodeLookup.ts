import type { ReceiptSubmission } from './types';

export type LookupSource =
  | 'local-history'
  | 'open-food-facts'
  | 'offline-catalog'
  | 'not-found';

export interface ProductLookupResult {
  upc: string;
  name?: string;
  source: LookupSource;
}

export const RETAIL_BARCODE_FORMATS = [
  'upc_a',
  'upc_e',
  'ean_13',
  'ean_8',
  'code_128',
  'code_39',
  'itf',
] as const;

export type RetailBarcodeFormat = (typeof RETAIL_BARCODE_FORMATS)[number];

export interface NativeDetectedBarcode {
  rawValue?: string;
  format?: string;
}

export interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<NativeDetectedBarcode[]>;
}

export interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

/**
 * Fallback staple catalog used ONLY when both the local receipt ledger and
 * Open Food Facts return no match (e.g. offline mode or sandboxed networks).
 */
const OFFLINE_GROCERY_CATALOG: Record<string, string> = {
  '049000028904': 'COCA-COLA CLASSIC 12 FL OZ',
  '049000006346': 'COCA-COLA CLASSIC 20 FL OZ',
  '049000050103': 'SPRITE LEMON-LIME SODA 12 FL OZ',
  '012000001291': 'PEPSI COLA 12 FL OZ',
  '038000138416': "KELLOGG'S FROSTED FLAKES 13.5 OZ",
  '016000275287': 'GENERAL MILLS CHEERIOS 18 OZ',
  '021130126026': 'LUCERNE ORGANIC WHOLE MILK 1 GAL',
  '041196010183': 'PROGRESSO CHICKEN NOODLE SOUP 19 OZ',
  '051000012517': "CAMPBELL'S TOMATO SOUP 10.75 OZ",
  '037000865452': 'BOUNTY PAPER TOWELS 2 ROLLS',
};

export function normalizeUpcCode(raw: string): string {
  return raw.replace(/[^0-9]/g, '').trim();
}

/**
 * Computes the standard UPC-A modulo-10 check digit from 11 data digits.
 */
export function computeUpcACheckDigit(elevenDigits: string): number {
  const digits = elevenDigits
    .replace(/\D/g, '')
    .padStart(11, '0')
    .slice(0, 11)
    .split('')
    .map(Number);

  let oddSum = 0;
  let evenSum = 0;
  for (let i = 0; i < digits.length; i++) {
    if (i % 2 === 0) oddSum += digits[i];
    else evenSum += digits[i];
  }
  return (10 - ((oddSum * 3 + evenSum) % 10)) % 10;
}

/**
 * Validates check digits for EAN-8 (8 digits), UPC-A (12 digits), or EAN-13 (13 digits).
 */
export function isValidUpcOrEan(rawCode: string): boolean {
  const code = normalizeUpcCode(rawCode);
  if (code.length !== 8 && code.length !== 12 && code.length !== 13) {
    return false;
  }
  const digits = code.split('').map(Number);
  const check = digits[digits.length - 1];
  const body = digits.slice(0, -1);

  let sum = 0;
  // GS1 weights alternate 3, 1 from right-to-left starting at the rightmost body digit
  for (let i = 0; i < body.length; i++) {
    const fromRight = body.length - 1 - i;
    const weight = fromRight % 2 === 0 ? 3 : 1;
    sum += body[i] * weight;
  }
  const expected = (10 - (sum % 10)) % 10;
  return check === expected;
}

/**
 * Returns equivalent 12-digit UPC-A and 13-digit EAN-13 variants for matching across databases.
 */
export function expandBarcodeCandidates(rawUpc: string): string[] {
  const upc = normalizeUpcCode(rawUpc);
  if (!upc) return [];

  const candidates = new Set<string>([upc]);
  if (upc.length === 12) {
    candidates.add(`0${upc}`);
  } else if (upc.length === 13 && upc.startsWith('0')) {
    candidates.add(upc.slice(1));
  } else if (upc.length > 0 && upc.length < 12) {
    const padded12 = upc.padStart(12, '0');
    candidates.add(padded12);
    candidates.add(`0${padded12}`);
  }
  return Array.from(candidates);
}

/**
 * Filters browser-supported BarcodeDetector formats down to grocery retail formats.
 */
export function selectSupportedBarcodeFormats(
  availableFormats?: string[]
): RetailBarcodeFormat[] {
  if (!availableFormats || availableFormats.length === 0) {
    return [...RETAIL_BARCODE_FORMATS];
  }
  const supportedSet = new Set(availableFormats.map((f) => f.toLowerCase()));
  return RETAIL_BARCODE_FORMATS.filter((fmt) => supportedSet.has(fmt));
}

export function formatProductDisplayName(
  productName?: string,
  brands?: string,
  quantity?: string
): string | undefined {
  const cleanName = productName?.trim() || '';
  if (!cleanName) return undefined;

  const cleanBrand = brands?.split(',')[0]?.trim() || '';
  const cleanQty = quantity?.trim() || '';

  const parts: string[] = [];
  if (
    cleanBrand &&
    !cleanName.toLowerCase().startsWith(cleanBrand.toLowerCase())
  ) {
    parts.push(cleanBrand);
  }
  parts.push(cleanName);
  if (cleanQty && !cleanName.toLowerCase().includes(cleanQty.toLowerCase())) {
    parts.push(cleanQty);
  }
  return parts.join(' ').toUpperCase();
}

/**
 * Resolves a product name from a scanned barcode:
 * 1. Checks existing local/synced submissions (exact or UPC-A/EAN-13 equivalent).
 * 2. Queries the public Open Food Facts API v2 (CORS-enabled, no API key required).
 * 3. Falls back to the built-in offline staple catalog if offline or unmatched.
 */
export async function lookupProductByUpc(
  rawUpc: string,
  existingSubmissions: ReceiptSubmission[] = []
): Promise<ProductLookupResult> {
  const upc = normalizeUpcCode(rawUpc);
  if (!upc) return { upc: '', source: 'not-found' };

  const candidates = expandBarcodeCandidates(upc);
  const candidateSet = new Set(candidates);

  // 1. Local/crowdsourced ledger match
  for (const sub of existingSubmissions) {
    for (const item of sub.items) {
      if (!item.upc || !item.name.trim()) continue;
      const itemCandidates = expandBarcodeCandidates(item.upc);
      if (itemCandidates.some((c) => candidateSet.has(c))) {
        return { upc, name: item.name, source: 'local-history' };
      }
    }
  }

  // 2. Open Food Facts public lookup
  for (const queryCode of candidates.slice(0, 2)) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
          queryCode
        )}.json?fields=product_name,product_name_en,generic_name,brands,quantity`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);

      if (res.ok) {
        const data = (await res.json()) as {
          status?: number;
          product?: {
            product_name?: string;
            product_name_en?: string;
            generic_name?: string;
            brands?: string;
            quantity?: string;
          };
        };
        if (data.status === 1 && data.product) {
          const rawProductName =
            data.product.product_name_en ||
            data.product.product_name ||
            data.product.generic_name;
          const formatted = formatProductDisplayName(
            rawProductName,
            data.product.brands,
            data.product.quantity
          );
          if (formatted) {
            return { upc, name: formatted, source: 'open-food-facts' };
          }
        }
      }
    } catch {
      // Offline or blocked network; continue to fallback
      break;
    }
  }

  // 3. Offline staple catalog fallback
  for (const candidate of candidates) {
    const match = OFFLINE_GROCERY_CATALOG[candidate];
    if (match) {
      return { upc, name: match, source: 'offline-catalog' };
    }
  }

  return { upc, source: 'not-found' };
}

/**
 * Instantiates the browser's native BarcodeDetector if available and configured
 * with at least one retail barcode format.
 */
export async function createNativeBarcodeDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === 'undefined') return null;

  const globalDetector = (
    window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }
  ).BarcodeDetector;

  if (!globalDetector) return null;

  try {
    let formats: RetailBarcodeFormat[] = [...RETAIL_BARCODE_FORMATS];
    if (typeof globalDetector.getSupportedFormats === 'function') {
      const supported = await globalDetector.getSupportedFormats();
      formats = selectSupportedBarcodeFormats(supported);
      if (formats.length === 0) return null;
    }
    return new globalDetector({ formats });
  } catch {
    return null;
  }
}

/**
 * Decodes a barcode from an image File using native BarcodeDetector when available,
 * falling back to @zxing/browser BrowserMultiFormatReader for universal support.
 */
export async function decodeBarcodeFromFile(
  file: File
): Promise<{ code: string; engine: 'native' | 'zxing' } | null> {
  const detector = await createNativeBarcodeDetector();
  if (detector) {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const found = await detector.detect(bitmap);
        const raw = found.find((f) => f.rawValue?.trim())?.rawValue?.trim();
        if (raw) {
          return { code: raw, engine: 'native' };
        }
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through to ZXing
    }
  }

  // Universal fallback via @zxing/browser
  try {
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
      await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
    ]);
    const reader = new BrowserMultiFormatReader(hints);
    const url = URL.createObjectURL(file);
    try {
      const result = await reader.decodeFromImageUrl(url);
      const text = result.getText().trim();
      return text ? { code: text, engine: 'zxing' } : null;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

// UPC-A Left/Right digit bit patterns for crisp client-side test barcode generation
const UPCA_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
const UPCA_R = [
  '1110010',
  '1100110',
  '1101100',
  '1000010',
  '1011100',
  '1001110',
  '1010000',
  '1000100',
  '1001000',
  '1110100',
];

/**
 * Generates a scannable UPC-A PNG File on an offscreen canvas (for testing without hardware camera).
 */
export async function createSampleUpcBarcodeFile(
  elevenDigits = '04900002890'
): Promise<File> {
  const digits = elevenDigits
    .replace(/\D/g, '')
    .padStart(11, '0')
    .slice(0, 11)
    .split('')
    .map(Number);
  const check = computeUpcACheckDigit(digits.join(''));
  const full = [...digits, check];

  let bits = '101'; // Left guard
  for (let i = 0; i < 6; i++) bits += UPCA_L[full[i]];
  bits += '01010'; // Center guard
  for (let i = 6; i < 12; i++) bits += UPCA_R[full[i]];
  bits += '101'; // Right guard

  const moduleW = 4;
  const quiet = 36;
  const width = bits.length * moduleW + quiet * 2;
  const height = 220;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#000000';
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      ctx.fillRect(quiet + i * moduleW, 24, moduleW, 148);
    }
  }

  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(full.join(''), width / 2, 202);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))),
      'image/png'
    );
  });
  return new File([blob], `upc-${full.join('')}.png`, { type: 'image/png' });
}
