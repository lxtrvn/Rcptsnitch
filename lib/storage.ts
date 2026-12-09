import type { ReceiptSubmission } from './types';

const SUBMISSIONS_KEY = 'pricewatch_submissions_v1';
const SEEDED_FLAG_KEY = 'pricewatch_seeded_v2';

/**
 * Starter US grocery receipt and ESL ledger spanning November–December 2026,
 * grounded in U.S. Bureau of Labor Statistics (BLS) city average retail prices
 * (whole milk ~$4.10/gal, Grade A large eggs ~$2.32/doz, ground beef ~$6.76–$6.89/lb,
 * white bread ~$1.86/lb, boneless chicken breast ~$4.10/lb, stick butter ~$3.98/lb,
 * natural cheddar ~$6.13/lb, sliced bacon ~$6.69/lb, ground coffee ~$9.25/lb, bananas ~$0.66/lb).
 */
export const STARTER_SUBMISSIONS: ReceiptSubmission[] = [
  {
    id: 'starter-2026-11-02',
    createdAt: '2026-11-02T17:18:00.000Z',
    purchasedAt: '2026-11-02T17:12',
    storeChain: 'Aldi',
    cityState: 'Chicago, IL',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1102-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '041498162313',
        chargedPrice: 3.95,
        shelfMismatch: false,
      },
      {
        id: 'st-1102-b',
        name: 'GRADE A LARGE EGGS 12CT',
        upc: '041498170110',
        chargedPrice: 2.19,
        shelfMismatch: false,
      },
      {
        id: 'st-1102-c',
        name: 'WHITE PAN BREAD 20 OZ',
        upc: '041498114022',
        chargedPrice: 1.79,
        shelfMismatch: false,
      },
      {
        id: 'st-1102-d',
        name: 'BANANAS 1 LB',
        chargedPrice: 0.62,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-11-07',
    createdAt: '2026-11-07T11:42:00.000Z',
    purchasedAt: '2026-11-07T11:36',
    storeChain: 'Walmart',
    cityState: 'Phoenix, AZ',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1107-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '078742351865',
        chargedPrice: 3.98,
        shelfMismatch: false,
      },
      {
        id: 'st-1107-b',
        name: '100% GROUND BEEF 1 LB',
        upc: '078742118246',
        chargedPrice: 6.58,
        shelfMismatch: false,
      },
      {
        id: 'st-1107-c',
        name: 'BONELESS CHICKEN BREAST 1 LB',
        chargedPrice: 3.97,
        shelfMismatch: false,
      },
      {
        id: 'st-1107-d',
        name: 'COCA-COLA CLASSIC 12 FL OZ',
        upc: '049000028904',
        chargedPrice: 7.48,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-11-12',
    createdAt: '2026-11-12T18:10:00.000Z',
    purchasedAt: '2026-11-12T18:05',
    storeChain: 'Kroger',
    cityState: 'Denver, CO',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1112-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '001111041660',
        chargedPrice: 4.19,
        shelfMismatch: true,
        shelfPrice: 3.79,
      },
      {
        id: 'st-1112-b',
        name: 'GRADE A LARGE EGGS 12CT',
        upc: '001111060903',
        chargedPrice: 2.29,
        shelfMismatch: false,
      },
      {
        id: 'st-1112-c',
        name: 'STICK BUTTER UNSALTED 16 OZ',
        upc: '001111089300',
        chargedPrice: 3.99,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-11-16',
    createdAt: '2026-11-16T15:24:00.000Z',
    purchasedAt: '2026-11-16T15:18',
    storeChain: 'H-E-B',
    cityState: 'Austin, TX',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1116-a',
        name: '100% GROUND BEEF 1 LB',
        upc: '041220784127',
        chargedPrice: 6.72,
        shelfMismatch: false,
      },
      {
        id: 'st-1116-b',
        name: 'SHARP CHEDDAR CHEESE 16 OZ',
        upc: '041220319046',
        chargedPrice: 5.98,
        shelfMismatch: false,
      },
      {
        id: 'st-1116-c',
        name: 'WHITE PAN BREAD 20 OZ',
        upc: '041220651108',
        chargedPrice: 1.88,
        shelfMismatch: false,
      },
      {
        id: 'st-1116-d',
        name: 'BANANAS 1 LB',
        chargedPrice: 0.64,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-11-21',
    createdAt: '2026-11-21T14:22:00.000Z',
    purchasedAt: '2026-11-21T14:20',
    storeChain: 'Kroger',
    cityState: 'Denver, CO',
    captureType: 'esl',
    source: 'local',
    items: [
      {
        id: 'st-1121-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '001111041660',
        chargedPrice: 4.39,
        shelfMismatch: true,
        shelfPrice: 3.99,
      },
      {
        id: 'st-1121-b',
        name: 'SLICED HICKORY BACON 16 OZ',
        upc: '001111097145',
        chargedPrice: 6.79,
        shelfMismatch: true,
        shelfPrice: 5.99,
      },
      {
        id: 'st-1121-c',
        name: 'GROUND ROAST COFFEE 12 OZ',
        upc: '001111085412',
        chargedPrice: 8.99,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-11-26',
    createdAt: '2026-11-26T09:50:00.000Z',
    purchasedAt: '2026-11-26T09:44',
    storeChain: 'Publix',
    cityState: 'Atlanta, GA',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1126-a',
        name: 'GRADE A LARGE EGGS 12CT',
        upc: '041415024113',
        chargedPrice: 2.49,
        shelfMismatch: false,
      },
      {
        id: 'st-1126-b',
        name: 'STICK BUTTER UNSALTED 16 OZ',
        upc: '041415018228',
        chargedPrice: 4.29,
        shelfMismatch: false,
      },
      {
        id: 'st-1126-c',
        name: 'BONELESS CHICKEN BREAST 1 LB',
        chargedPrice: 4.19,
        shelfMismatch: false,
      },
      {
        id: 'st-1126-d',
        name: "KELLOGG'S FROSTED FLAKES 13.5 OZ",
        upc: '038000138416',
        chargedPrice: 5.19,
        shelfMismatch: true,
        shelfPrice: 4.29,
      },
    ],
  },
  {
    id: 'starter-2026-11-29',
    createdAt: '2026-11-29T16:15:00.000Z',
    purchasedAt: '2026-11-29T16:10',
    storeChain: 'Target',
    cityState: 'Minneapolis, MN',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1129-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '085239041123',
        chargedPrice: 4.09,
        shelfMismatch: false,
      },
      {
        id: 'st-1129-b',
        name: 'WHITE PAN BREAD 20 OZ',
        upc: '085239011881',
        chargedPrice: 1.95,
        shelfMismatch: false,
      },
      {
        id: 'st-1129-c',
        name: 'GENERAL MILLS CHEERIOS 18 OZ',
        upc: '016000275287',
        chargedPrice: 5.49,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-12-02',
    createdAt: '2026-12-02T11:45:00.000Z',
    purchasedAt: '2026-12-02T11:40',
    storeChain: 'Safeway',
    cityState: 'Boulder, CO',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1202-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '021130126026',
        chargedPrice: 4.49,
        shelfMismatch: false,
      },
      {
        id: 'st-1202-b',
        name: '100% GROUND BEEF 1 LB',
        upc: '021130441020',
        chargedPrice: 6.89,
        shelfMismatch: false,
      },
      {
        id: 'st-1202-c',
        name: 'SHARP CHEDDAR CHEESE 16 OZ',
        upc: '021130089147',
        chargedPrice: 6.29,
        shelfMismatch: true,
        shelfPrice: 5.49,
      },
    ],
  },
  {
    id: 'starter-2026-12-04',
    createdAt: '2026-12-04T19:05:00.000Z',
    purchasedAt: '2026-12-04T18:58',
    storeChain: 'Walmart',
    cityState: 'Phoenix, AZ',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1204-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '078742351865',
        chargedPrice: 4.12,
        shelfMismatch: false,
      },
      {
        id: 'st-1204-b',
        name: 'GRADE A LARGE EGGS 12CT',
        upc: '078742127088',
        chargedPrice: 2.34,
        shelfMismatch: false,
      },
      {
        id: 'st-1204-c',
        name: '100% GROUND BEEF 1 LB',
        upc: '078742118246',
        chargedPrice: 6.84,
        shelfMismatch: false,
      },
      {
        id: 'st-1204-d',
        name: 'BANANAS 1 LB',
        chargedPrice: 0.66,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-12-06',
    createdAt: '2026-12-06T13:30:00.000Z',
    purchasedAt: '2026-12-06T13:24',
    storeChain: "Trader Joe's",
    cityState: 'Seattle, WA',
    captureType: 'receipt',
    source: 'local',
    items: [
      {
        id: 'st-1206-a',
        name: 'GRADE A LARGE EGGS 12CT',
        chargedPrice: 2.49,
        shelfMismatch: false,
      },
      {
        id: 'st-1206-b',
        name: 'STICK BUTTER UNSALTED 16 OZ',
        chargedPrice: 3.99,
        shelfMismatch: false,
      },
      {
        id: 'st-1206-c',
        name: 'GROUND ROAST COFFEE 12 OZ',
        chargedPrice: 8.49,
        shelfMismatch: false,
      },
      {
        id: 'st-1206-d',
        name: 'BANANAS 1 LB',
        chargedPrice: 0.69,
        shelfMismatch: false,
      },
    ],
  },
  {
    id: 'starter-2026-12-08',
    createdAt: '2026-12-08T17:52:00.000Z',
    purchasedAt: '2026-12-08T17:46',
    storeChain: 'Kroger',
    cityState: 'Denver, CO',
    captureType: 'esl',
    source: 'local',
    items: [
      {
        id: 'st-1208-a',
        name: 'WHOLE MILK 1 GAL',
        upc: '001111041660',
        chargedPrice: 4.29,
        shelfMismatch: true,
        shelfPrice: 3.89,
      },
      {
        id: 'st-1208-b',
        name: '100% GROUND BEEF 1 LB',
        upc: '001111092401',
        chargedPrice: 6.99,
        shelfMismatch: false,
      },
      {
        id: 'st-1208-c',
        name: 'BONELESS CHICKEN BREAST 1 LB',
        upc: '001111096119',
        chargedPrice: 4.19,
        shelfMismatch: false,
      },
      {
        id: 'st-1208-d',
        name: 'SLICED HICKORY BACON 16 OZ',
        upc: '001111097145',
        chargedPrice: 6.69,
        shelfMismatch: false,
      },
      {
        id: 'st-1208-e',
        name: 'WHITE PAN BREAD 20 OZ',
        upc: '001111004221',
        chargedPrice: 1.89,
        shelfMismatch: false,
      },
    ],
  },
];

export function loadLocalSubmissions(): ReceiptSubmission[] {
  if (typeof window === 'undefined') return STARTER_SUBMISSIONS;
  try {
    const seededV2 = localStorage.getItem(SEEDED_FLAG_KEY);
    const raw = localStorage.getItem(SUBMISSIONS_KEY);

    if (!seededV2) {
      const existing = raw ? (JSON.parse(raw) as ReceiptSubmission[]) : [];
      const userEntries = existing.filter((s) => !s.id.startsWith('starter'));
      const merged = sortByNewest([...userEntries, ...STARTER_SUBMISSIONS]);
      localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(merged));
      localStorage.setItem(SEEDED_FLAG_KEY, '1');
      return merged;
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
