import type { ReceiptSubmission } from './types';

export interface HistoryPoint {
  submissionId: string;
  purchasedAt: string;
  timestampMs: number;
  storeChain: string;
  cityState: string;
  itemName: string;
  chargedPrice: number;
  shelfMismatch: boolean;
  shelfPrice?: number;
}

export function normalizeItemKey(name: string): string {
  return name.trim().toUpperCase().replace(/\s+/g, ' ');
}

export function buildItemPriceHistory(
  submissions: ReceiptSubmission[],
  itemKey: string,
  storeFilter = 'ALL'
): HistoryPoint[] {
  const normalizedTarget = normalizeItemKey(itemKey);
  if (!normalizedTarget) return [];

  const points: HistoryPoint[] = [];
  for (const sub of submissions) {
    if (storeFilter !== 'ALL' && sub.storeChain !== storeFilter) continue;
    for (const item of sub.items) {
      if (normalizeItemKey(item.name) !== normalizedTarget) continue;
      const ms = new Date(sub.purchasedAt).getTime();
      points.push({
        submissionId: sub.id,
        purchasedAt: sub.purchasedAt,
        timestampMs: Number.isNaN(ms) ? 0 : ms,
        storeChain: sub.storeChain,
        cityState: sub.cityState,
        itemName: item.name,
        chargedPrice: item.chargedPrice,
        shelfMismatch: item.shelfMismatch,
        shelfPrice: item.shelfPrice,
      });
    }
  }
  return points.sort((a, b) => a.timestampMs - b.timestampMs);
}

export function findPriorLoggedPrice(
  submissions: ReceiptSubmission[],
  currentSubmission: ReceiptSubmission,
  itemName: string
): { price: number; date: string } | undefined {
  const targetKey = normalizeItemKey(itemName);
  const subTime = new Date(currentSubmission.purchasedAt).getTime();

  const priors = submissions
    .filter((s) => s.id !== currentSubmission.id && new Date(s.purchasedAt).getTime() < subTime)
    .flatMap((s) =>
      s.items
        .filter((i) => normalizeItemKey(i.name) === targetKey)
        .map((i) => ({ price: i.chargedPrice, date: s.purchasedAt }))
    )
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return priors[0];
}
