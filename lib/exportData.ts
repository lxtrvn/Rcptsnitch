import type { ReceiptSubmission } from './types';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function csvEscape(value: string | number | boolean | undefined): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSubmissionsCsv(submissions: ReceiptSubmission[]): string {
  const headers = [
    'submission_id',
    'purchased_at',
    'store_chain',
    'city_state',
    'capture_type',
    'source',
    'item_name',
    'upc',
    'charged_price',
    'shelf_mismatch',
    'shelf_price',
    'overcharge_amount',
  ];

  const rows: string[] = [headers.join(',')];

  for (const sub of submissions) {
    for (const item of sub.items) {
      const overcharge =
        item.shelfMismatch && item.shelfPrice !== undefined
          ? (item.chargedPrice - item.shelfPrice).toFixed(2)
          : '';
      rows.push(
        [
          csvEscape(sub.id),
          csvEscape(sub.purchasedAt),
          csvEscape(sub.storeChain),
          csvEscape(sub.cityState),
          csvEscape(sub.captureType),
          csvEscape(sub.source),
          csvEscape(item.name),
          csvEscape(item.upc),
          csvEscape(item.chargedPrice.toFixed(2)),
          csvEscape(item.shelfMismatch),
          csvEscape(item.shelfPrice !== undefined ? item.shelfPrice.toFixed(2) : ''),
          csvEscape(overcharge),
        ].join(',')
      );
    }
  }

  return rows.join('\n');
}

export function exportSubmissionsAsJson(submissions: ReceiptSubmission[]): void {
  const payload = JSON.stringify(submissions, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `pricewatch-dataset-${stamp}.json`);
}

export function exportSubmissionsAsCsv(submissions: ReceiptSubmission[]): void {
  const csv = buildSubmissionsCsv(submissions);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `pricewatch-dataset-${stamp}.csv`);
}
