import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReceiptText } from './receiptParser';
import { processGrayscaleAndThreshold, parseExifDateString } from './imageProcessing';
import { buildItemPriceHistory, findPriorLoggedPrice } from './analytics';
import { buildSubmissionsCsv, csvEscape } from './exportData';
import {
  computeUpcACheckDigit,
  expandBarcodeCandidates,
  formatProductDisplayName,
  isValidUpcOrEan,
  lookupProductByUpc,
  normalizeUpcCode,
  selectSupportedBarcodeFormats,
} from './barcodeLookup';
import { formatCameraErrorMessage } from './barcodeScanner';
import { formatSupabaseError } from './storage';
import type { ReceiptSubmission } from './types';

test('parseReceiptText extracts store chain, city/state, date/time, UPC, and ignores summary lines', () => {
  const sample = `
    KROGER FRESH MARKET
    1420 E COLFAX AVE
    DENVER, CO 80218
    12/04/2026 05:42 PM
    001111041660 ORGANIC MILK 1G 6.49 F
    HASS AVOCADOS 4CT BAG 5.99 F
    SUBTOTAL 12.48
    SALES TAX 0.45
    TOTAL 12.93
    VISA TEND ************4829 12.93
  `;

  const parsed = parseReceiptText(sample);
  assert.equal(parsed.storeChain, 'Kroger');
  assert.equal(parsed.cityState, 'Denver, CO');
  assert.equal(parsed.purchasedAt, '2026-12-04T17:42');
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].name, 'ORGANIC MILK 1G');
  assert.equal(parsed.items[0].upc, '001111041660');
  assert.equal(parsed.items[0].chargedPrice, 6.49);
  assert.equal(parsed.items[1].name, 'HASS AVOCADOS 4CT BAG');
  assert.equal(parsed.items[1].chargedPrice, 5.99);
});

test('processGrayscaleAndThreshold produces crisp binary pixels in adaptive mode', () => {
  // 20x20 image with dark text block on light paper
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isInk = x >= 6 && x <= 12 && y >= 6 && y <= 12;
      const val = isInk ? 40 : 220;
      rgba[idx] = val;
      rgba[idx + 1] = val;
      rgba[idx + 2] = val;
      rgba[idx + 3] = 255;
    }
  }

  processGrayscaleAndThreshold(rgba, w, h, 'adaptive', 0.14);

  // Ink center pixel should become black (0), background corner should become white (255)
  const centerIdx = (9 * w + 9) * 4;
  const cornerIdx = 0;
  assert.equal(rgba[centerIdx], 0);
  assert.equal(rgba[cornerIdx], 255);
});

test('parseExifDateString converts EXIF colon format to datetime-local format', () => {
  assert.equal(parseExifDateString('2026:12:04 17:42:10'), '2026-12-04T17:42');
  assert.equal(parseExifDateString('invalid'), null);
});

test('analytics buildItemPriceHistory and findPriorLoggedPrice track surge chronologically', () => {
  const subs: ReceiptSubmission[] = [
    {
      id: 's2',
      createdAt: '2026-12-01T10:00:00Z',
      purchasedAt: '2026-12-01T10:00',
      storeChain: 'Kroger',
      cityState: 'Denver, CO',
      captureType: 'receipt',
      source: 'local',
      items: [{ id: 'i2', name: 'ORGANIC MILK 1G', chargedPrice: 6.99, shelfMismatch: false }],
    },
    {
      id: 's1',
      createdAt: '2026-11-10T10:00:00Z',
      purchasedAt: '2026-11-10T10:00',
      storeChain: 'Kroger',
      cityState: 'Denver, CO',
      captureType: 'receipt',
      source: 'local',
      items: [{ id: 'i1', name: 'organic milk 1g', chargedPrice: 5.99, shelfMismatch: false }],
    },
  ];

  const history = buildItemPriceHistory(subs, 'ORGANIC MILK 1G', 'Kroger');
  assert.equal(history.length, 2);
  assert.equal(history[0].chargedPrice, 5.99);
  assert.equal(history[1].chargedPrice, 6.99);

  const prior = findPriorLoggedPrice(subs, subs[0], 'ORGANIC MILK 1G');
  assert.deepEqual(prior, { price: 5.99, date: '2026-11-10T10:00' });
});

test('CSV export properly escapes commas and quotes and computes overcharge', () => {
  assert.equal(csvEscape('Milk, "Organic"'), '"Milk, ""Organic"""');
  const csv = buildSubmissionsCsv([
    {
      id: 'r1',
      createdAt: '2026-12-01T12:00:00Z',
      purchasedAt: '2026-12-01T12:00',
      storeChain: 'Kroger',
      cityState: 'Denver, CO',
      captureType: 'receipt',
      source: 'local',
      items: [
        {
          id: 'i1',
          name: 'MILK, 1 GAL',
          upc: '001111041660',
          chargedPrice: 6.49,
          shelfMismatch: true,
          shelfPrice: 5.29,
        },
      ],
    },
  ]);

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[1], /"MILK, 1 GAL"/);
  assert.match(lines[1], /,6\.49,true,5\.29,1\.20$/);
});

test('barcode helpers normalize UPCs and format product display names cleanly', () => {
  assert.equal(normalizeUpcCode(' 0011-1104-1660 '), '001111041660');
  assert.equal(
    formatProductDisplayName('Organic Whole Milk', 'Horizon, Inc.', '1 Gal'),
    'HORIZON ORGANIC WHOLE MILK 1 GAL'
  );
  assert.equal(
    formatProductDisplayName('Coca-Cola Classic', 'Coca-Cola', '12 fl oz'),
    'COCA-COLA CLASSIC 12 FL OZ'
  );
});

test('barcode check-digit validation, candidate expansion, and format filtering work accurately', () => {
  assert.equal(computeUpcACheckDigit('04900002890'), 4);
  assert.equal(isValidUpcOrEan('049000028904'), true);
  assert.equal(isValidUpcOrEan('049000028905'), false);
  assert.equal(isValidUpcOrEan('0049000028904'), true); // EAN-13 with leading 0
  assert.equal(isValidUpcOrEan('12345'), false);

  assert.deepEqual(expandBarcodeCandidates('049000028904'), [
    '049000028904',
    '0049000028904',
  ]);
  assert.deepEqual(expandBarcodeCandidates('0049000028904'), [
    '0049000028904',
    '049000028904',
  ]);

  assert.deepEqual(
    selectSupportedBarcodeFormats(['qr_code', 'upc_a', 'ean_13', 'aztec']),
    ['upc_a', 'ean_13']
  );
});

test('lookupProductByUpc matches local ledger across UPC-A / EAN-13 variants', async () => {
  const subs: ReceiptSubmission[] = [
    {
      id: 's1',
      createdAt: '2026-12-01T10:00:00Z',
      purchasedAt: '2026-12-01T10:00',
      storeChain: 'Kroger',
      cityState: 'Denver, CO',
      captureType: 'receipt',
      source: 'local',
      items: [
        {
          id: 'i1',
          name: 'ORGANIC WHOLE MILK 1 GAL',
          upc: '001111041660',
          chargedPrice: 6.49,
          shelfMismatch: false,
        },
      ],
    },
  ];

  // Querying with 13-digit EAN-13 equivalent should match 12-digit local entry
  const localMatch = await lookupProductByUpc('0001111041660', subs);
  assert.equal(localMatch.name, 'ORGANIC WHOLE MILK 1 GAL');
  assert.equal(localMatch.source, 'local-history');
});

test('formatCameraErrorMessage returns clear user guidance per error type', () => {
  const denied = new Error('Permission denied');
  denied.name = 'NotAllowedError';
  assert.match(formatCameraErrorMessage(denied), /permission was denied/i);

  const missing = new Error('Requested device not found');
  missing.name = 'NotFoundError';
  assert.match(formatCameraErrorMessage(missing), /no camera device/i);
});

test('formatSupabaseError formats PostgreSQL 42501 and 42P01 payloads clearly', () => {
  const perm = formatSupabaseError(
    401,
    JSON.stringify({
      code: '42501',
      details: null,
      hint: 'Grant the required privileges to the current role with: GRANT INSERT ON public.receipt_submissions TO anon;',
      message: 'permission denied for table receipt_submissions',
    })
  );
  assert.match(perm, /code 42501/i);
  assert.match(perm, /grant select and insert/i);

  const missingTable = formatSupabaseError(
    404,
    JSON.stringify({ code: '42P01', message: 'relation does not exist' })
  );
  assert.match(missingTable, /does not exist yet/i);

  assert.equal(formatSupabaseError(500, 'Internal error'), 'Supabase HTTP 500: Internal error');
});


