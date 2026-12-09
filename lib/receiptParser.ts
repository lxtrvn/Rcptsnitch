import type { ReceiptLineItem } from './types';

export interface ParsedReceiptData {
  rawText: string;
  storeChain: string;
  cityState: string;
  purchasedAt?: string;
  items: ReceiptLineItem[];
}

const KNOWN_CHAINS: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\bWAL[-\s]?MART\b/i, canonical: 'Walmart' },
  { pattern: /\bTARGET\b/i, canonical: 'Target' },
  { pattern: /\bKROGER\b/i, canonical: 'Kroger' },
  { pattern: /\bSAFEWAY\b/i, canonical: 'Safeway' },
  { pattern: /\bALBERTSONS\b/i, canonical: 'Albertsons' },
  { pattern: /\bTRADER\s*JOE'?S?\b/i, canonical: "Trader Joe's" },
  { pattern: /\bWHOLE\s*FOODS\b/i, canonical: 'Whole Foods Market' },
  { pattern: /\bALDI\b/i, canonical: 'ALDI' },
  { pattern: /\bPUBLIX\b/i, canonical: 'Publix' },
  { pattern: /\bH-?E-?B\b/i, canonical: 'H-E-B' },
  { pattern: /\bWEGMANS\b/i, canonical: 'Wegmans' },
  { pattern: /\bCOSTCO\b/i, canonical: 'Costco' },
  { pattern: /\bSPROUTS\b/i, canonical: 'Sprouts Farmers Market' },
  { pattern: /\bMEIJER\b/i, canonical: 'Meijer' },
  { pattern: /\bFRY'?S\b/i, canonical: "Fry's Food" },
  { pattern: /\bRALPHS\b/i, canonical: 'Ralphs' },
  { pattern: /\bKING\s*SOOPERS\b/i, canonical: 'King Soopers' },
  { pattern: /\bFOOD\s*LION\b/i, canonical: 'Food Lion' },
  { pattern: /\bWINCO\b/i, canonical: 'WinCo Foods' },
  { pattern: /\bFRED\s*MEYER\b/i, canonical: 'Fred Meyer' },
  { pattern: /\bSMITH'?S\b/i, canonical: "Smith's" },
  { pattern: /\bHY-?VEE\b/i, canonical: 'Hy-Vee' },
  { pattern: /\bGIANT\s*EAGLE\b/i, canonical: 'Giant Eagle' },
  { pattern: /\bGIANT\b/i, canonical: 'Giant' },
  { pattern: /\bSHOPRITE\b/i, canonical: 'ShopRite' },
  { pattern: /\bLIDL\b/i, canonical: 'Lidl' },
  { pattern: /\bCVS\b/i, canonical: 'CVS' },
  { pattern: /\bWALGREENS\b/i, canonical: 'Walgreens' },
];

const IGNORE_LINE_KEYWORDS =
  /\b(SUBTOTAL|SUB-TOTAL|TAX|SALES\s*TAX|TOTAL|BALANCE|AMOUNT\s*DUE|CHANGE|CASH|VISA|MASTERCARD|AMEX|DISCOVER|DEBIT|CREDIT|EBT|SNAP|CARD|SAVINGS|YOU\s*SAVED|DISCOUNT|TENDER|AUTH|APPROVAL|REF#|TERMINAL|STORE\s*#|CASHIER|LOYALTY)\b/i;

const US_STATE_CODES =
  'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `item-${Math.random().toString(36).slice(2, 10)}`;
}

export function extractDateTimeFromLines(lines: string[]): string | undefined {
  let datePart: string | undefined;
  let timePart = '12:00';

  const usDateRe = /\b(0?[1-9]|1[0-2])[/-](0?[1-9]|[12]\d|3[01])[/-](20\d{2}|\d{2})\b/;
  const isoDateRe = /\b(20\d{2})[/-](0?[1-9]|1[0-2])[/-](0?[1-9]|[12]\d|3[01])\b/;
  const timeRe = /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\s*(AM|PM)?\b/i;

  for (const line of lines) {
    if (!datePart) {
      const iso = line.match(isoDateRe);
      if (iso) {
        datePart = `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
      } else {
        const us = line.match(usDateRe);
        if (us) {
          const year = us[3].length === 2 ? `20${us[3]}` : us[3];
          datePart = `${year}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
        }
      }
    }

    const tm = line.match(timeRe);
    if (tm) {
      let hr = Number.parseInt(tm[1], 10);
      const min = tm[2];
      const ampm = tm[3]?.toUpperCase();
      if (ampm === 'PM' && hr < 12) hr += 12;
      if (ampm === 'AM' && hr === 12) hr = 0;
      timePart = `${String(hr).padStart(2, '0')}:${min}`;
    }
  }

  return datePart ? `${datePart}T${timePart}` : undefined;
}

export function parseReceiptText(rawText: string): ParsedReceiptData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let storeChain = '';
  for (const line of lines.slice(0, 10)) {
    for (const entry of KNOWN_CHAINS) {
      if (entry.pattern.test(line)) {
        storeChain = entry.canonical;
        break;
      }
    }
    if (storeChain) break;
  }

  if (!storeChain && lines.length > 0) {
    const headerCandidate = lines
      .slice(0, 4)
      .find((l) => /[A-Za-z]{3,}/.test(l) && !/\d{2}\/\d{2}/.test(l));
    if (headerCandidate) {
      storeChain = headerCandidate.replace(/[^A-Za-z0-9 '&-]/g, '').trim().slice(0, 40);
    }
  }

  let cityState = '';
  const cityStateRegex = new RegExp(
    `\\b([A-Za-z][A-Za-z\\s.'-]{1,22}),?\\s+(${US_STATE_CODES})\\b(?:\\s+\\d{5})?`,
    'i'
  );
  for (const line of lines.slice(0, 12)) {
    const match = line.match(cityStateRegex);
    if (match) {
      const city = match[1]
        .replace(/^\d+\s+/, '')
        .trim()
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const st = match[2].toUpperCase();
      cityState = `${city}, ${st}`;
      break;
    }
  }

  const purchasedAt = extractDateTimeFromLines(lines);

  const items: ReceiptLineItem[] = [];
  const priceLineRegex =
    /^(.{2,}?)\s+\$?\s*(\d{1,4}[.,]\d{2})\s*(?:[A-Za-z]{1,2}\*?)?$/;
  const upcRegex = /\b(\d{8,14})\b/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (IGNORE_LINE_KEYWORDS.test(line)) continue;

    const match = line.match(priceLineRegex);
    if (!match) continue;

    let rawDesc = match[1].trim();
    const priceNum = Number.parseFloat(match[2].replace(',', '.'));
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > 999.99) continue;

    if (/^\d+\s*[@xX]\s*\d/.test(rawDesc)) continue;

    let upc: string | undefined;
    const upcMatch = rawDesc.match(upcRegex);
    if (upcMatch) {
      upc = upcMatch[1];
      rawDesc = rawDesc.replace(upcMatch[1], '').trim();
    } else if (i > 0 && /^\d{8,14}$/.test(lines[i - 1].replace(/\s+/g, ''))) {
      upc = lines[i - 1].replace(/\s+/g, '');
    }

    const cleanedName = rawDesc
      .replace(/^[^A-Za-z0-9]+/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (cleanedName.length < 2 || !/[A-Za-z]/.test(cleanedName)) continue;

    items.push({
      id: generateId(),
      name: cleanedName,
      upc,
      chargedPrice: Number(priceNum.toFixed(2)),
      shelfMismatch: false,
    });
  }

  return {
    rawText,
    storeChain,
    cityState,
    purchasedAt,
    items,
  };
}
