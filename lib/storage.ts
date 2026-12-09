import type { ReceiptSubmission } from './types';

const SUBMISSIONS_KEY = 'pricewatch_submissions_v1';
const SEEDED_FLAG_KEY = 'pricewatch_seeded_v1';

export const STARTER_SUBMISSIONS: ReceiptSubmission[] = [
  {
    id: 'starter-1',
    createdAt: '2026-11-12T18:10:00.000Z',
    purchasedAt: '2026-11-12T18:05',
    storeChain: 'Kroger',
    cityState: 'Denver, CO',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'starter-1-a',
        name: 'ORGANIC WHOLE MILK 1 GAL',
        upc: '001111041660',
        chargedPrice: 6.49,
        shelfMismatch: true,
        shelfPrice: 5.29,
      },
      {
        id: 'starter-1-b',
        name: 'LARGE BROWN EGGS 12CT',
        upc: '001111060903',
        chargedPrice: 4.49,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2',
    createdAt: '2026-11-21T14:22:00.000Z',
    purchasedAt: '2026-11-21T14:20',
    storeChain: 'Kroger',
    cityState: 'Denver, CO',
    captureType: 'esl',
    source: 'local',
    items: [
      {
        id: 'starter-2-a',
        name: 'ORGANIC WHOLE MILK 1 GAL',
        upc: '001111041660',
        chargedPrice: 6.79,
        shelfMismatch: true,
        shelfPrice: 5.49,
      },
    ],
  },
  {
    id: 'starter-3',
    createdAt: '2026-12-02T11:45:00.000Z',
    purchasedAt: '2026-12-02T11:40',
    storeChain: 'Safeway',
    cityState: 'Boulder, CO',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'starter-3-a',
        name: 'ORGANIC WHOLE MILK 1 GAL',
        upc: '001111041660',
        chargedPrice: 6.99,
        shelfMismatch: false,
      },
      {
        id: 'starter-3-b',
        name: 'HASS AVOCADOS BAG 4CT',
        chargedPrice: 5.99,
        shelfMismatch: true,
        shelfPrice: 3.99,
      },
    ],
  },
];

export function loadLocalSubmissions(): ReceiptSubmission[] {
  if (typeof window === 'undefined') return STARTER_SUBMISSIONS;
  try {
    const seeded = localStorage.getItem(SEEDED_FLAG_KEY);
    const raw = localStorage.getItem(SUBMISSIONS_KEY);
    if (!seeded && !raw) {
      localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(STARTER_SUBMISSIONS));
      localStorage.setItem(SEEDED_FLAG_KEY, '1');
      return STARTER_SUBMISSIONS;
    }
    if (!raw) return [];
    return JSON.parse(raw) as ReceiptSubmission[];
  } catch {
    return [];
  }
}

export function saveLocalSubmissions(list: ReceiptSubmission[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(list));
  localStorage.setItem(SEEDED_FLAG_KEY, '1');
}

export async function fetchSubmissions(): Promise<{
  submissions: ReceiptSubmission[];
}> {
  const local = loadLocalSubmissions();
  return { submissions: sortByNewest(local) };
}

export async function saveSubmission(
  submission: ReceiptSubmission
): Promise<{ saved: ReceiptSubmission }> {
  const local = loadLocalSubmissions();
  saveLocalSubmissions([submission, ...local]);
  return { saved: submission };
}

export function resetStarterData(): ReceiptSubmission[] {
  saveLocalSubmissions(STARTER_SUBMISSIONS);
  return STARTER_SUBMISSIONS;
}

export function clearLocalSubmissions(): void {
  saveLocalSubmissions([]);
}

function sortByNewest(list: ReceiptSubmission[]): ReceiptSubmission[] {
  return [...list].sort(
    (a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime()
  );
}
