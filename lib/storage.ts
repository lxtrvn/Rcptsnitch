import type { ReceiptSubmission, SupabaseConfig } from './types';

const SUBMISSIONS_KEY = 'pricewatch_submissions_v1';
const SEEDED_FLAG_KEY = 'pricewatch_seeded_v1';
const SUPABASE_CONFIG_KEY = 'pricewatch_supabase_config_v1';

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

export function loadSupabaseConfig(): SupabaseConfig {
  if (typeof window === 'undefined') return { url: '', anonKey: '', enabled: false };
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (!raw) return { url: '', anonKey: '', enabled: false };
    const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
    return {
      url: parsed.url ?? '',
      anonKey: parsed.anonKey ?? '',
      enabled: Boolean(parsed.enabled && parsed.url && parsed.anonKey),
    };
  } catch {
    return { url: '', anonKey: '', enabled: false };
  }
}

export function saveSupabaseConfig(config: SupabaseConfig): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(config));
}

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

function cleanSupabaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function formatSupabaseError(status: number, bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as {
      code?: string;
      message?: string;
      hint?: string;
    };
    if (parsed.code === '42501') {
      return `Permission denied on table "receipt_submissions" (HTTP ${status}, code 42501). Run the updated SQL script in Supabase SQL Editor to grant SELECT and INSERT privileges to anon.`;
    }
    if (parsed.code === '42P01') {
      return `Table "receipt_submissions" does not exist yet (HTTP ${status}, code 42P01). Run the SQL schema script in Supabase SQL Editor first.`;
    }
    if (parsed.message) {
      const hintPart = parsed.hint ? ` (${parsed.hint})` : '';
      return `Supabase HTTP ${status}: ${parsed.message}${hintPart}`;
    }
  } catch {
    // Non-JSON error body
  }
  const trimmed = bodyText.trim().slice(0, 180);
  return trimmed ? `Supabase HTTP ${status}: ${trimmed}` : `Supabase HTTP ${status}`;
}

interface SupabaseRow {
  id: string;
  created_at: string;
  purchased_at: string;
  store_chain: string;
  city_state: string;
  capture_type: 'receipt' | 'esl';
  items: ReceiptSubmission['items'];
  notes?: string | null;
}

export async function testSupabaseConnection(url: string, anonKey: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const cleaned = cleanSupabaseUrl(url);
  if (!cleaned || !anonKey.trim()) {
    return { ok: false, message: 'Enter both Supabase URL and Anon Key.' };
  }
  try {
    const endpoint = `${cleaned}/rest/v1/receipt_submissions?select=id&limit=1`;
    const res = await fetch(endpoint, {
      headers: {
        apikey: anonKey.trim(),
        Authorization: `Bearer ${anonKey.trim()}`,
      },
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, message: formatSupabaseError(res.status, txt) };
    }
    return {
      ok: true,
      message: 'Connected to receipt_submissions table (read access verified).',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error reaching Supabase.',
    };
  }
}

export async function fetchSubmissions(config: SupabaseConfig): Promise<{
  submissions: ReceiptSubmission[];
  remoteError?: string;
}> {
  const local = loadLocalSubmissions();
  if (!config.enabled || !config.url || !config.anonKey) {
    return { submissions: sortByNewest(local) };
  }

  try {
    const endpoint = `${cleanSupabaseUrl(
      config.url
    )}/rest/v1/receipt_submissions?select=*&order=purchased_at.desc&limit=250`;

    const res = await fetch(endpoint, {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
      },
    });

    if (!res.ok) {
      throw new Error(formatSupabaseError(res.status, await res.text()));
    }

    const rows = (await res.json()) as SupabaseRow[];
    const remote: ReceiptSubmission[] = rows.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      purchasedAt: r.purchased_at,
      storeChain: r.store_chain,
      cityState: r.city_state,
      captureType: r.capture_type,
      items: Array.isArray(r.items) ? r.items : [],
      notes: r.notes ?? undefined,
      source: 'supabase',
    }));

    const byId = new Map<string, ReceiptSubmission>();
    for (const s of local) byId.set(s.id, s);
    for (const s of remote) byId.set(s.id, s);

    return { submissions: sortByNewest(Array.from(byId.values())) };
  } catch (err) {
    return {
      submissions: sortByNewest(local),
      remoteError: err instanceof Error ? err.message : 'Failed to fetch from Supabase',
    };
  }
}

async function postSubmissionToSupabase(
  submission: ReceiptSubmission,
  config: SupabaseConfig
): Promise<void> {
  const endpoint = `${cleanSupabaseUrl(config.url)}/rest/v1/receipt_submissions`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      id: submission.id,
      created_at: submission.createdAt,
      purchased_at: submission.purchasedAt,
      store_chain: submission.storeChain,
      city_state: submission.cityState,
      capture_type: submission.captureType,
      items: submission.items,
      notes: submission.notes ?? null,
    }),
  });

  if (!res.ok) {
    throw new Error(formatSupabaseError(res.status, await res.text()));
  }
}

export async function saveSubmission(
  submission: ReceiptSubmission,
  config: SupabaseConfig
): Promise<{ saved: ReceiptSubmission; remoteError?: string }> {
  const local = loadLocalSubmissions();
  saveLocalSubmissions([submission, ...local]);

  if (!config.enabled || !config.url || !config.anonKey) {
    return { saved: submission };
  }

  try {
    await postSubmissionToSupabase(submission, config);
    const synced: ReceiptSubmission = { ...submission, source: 'supabase' };
    const updated = loadLocalSubmissions().map((s) =>
      s.id === submission.id ? synced : s
    );
    saveLocalSubmissions(updated);
    return { saved: synced };
  } catch (err) {
    return {
      saved: submission,
      remoteError: err instanceof Error ? err.message : 'Saved locally; Supabase sync failed',
    };
  }
}

/**
 * Retries uploading any user-logged local submissions that have not yet synced to Supabase.
 */
export async function retrySupabaseSync(config: SupabaseConfig): Promise<{
  submissions: ReceiptSubmission[];
  remoteError?: string;
}> {
  const initial = await fetchSubmissions(config);
  if (initial.remoteError || !config.enabled || !config.url || !config.anonKey) {
    return initial;
  }

  const remoteIds = new Set(
    initial.submissions.filter((s) => s.source === 'supabase').map((s) => s.id)
  );
  const pendingLocal = loadLocalSubmissions().filter(
    (s) => s.source === 'local' && !s.id.startsWith('starter-') && !remoteIds.has(s.id)
  );

  for (const pending of pendingLocal) {
    try {
      await postSubmissionToSupabase(pending, config);
      const updated = loadLocalSubmissions().map((s) =>
        s.id === pending.id ? { ...s, source: 'supabase' as const } : s
      );
      saveLocalSubmissions(updated);
    } catch (err) {
      return {
        submissions: sortByNewest(loadLocalSubmissions()),
        remoteError: err instanceof Error ? err.message : 'Supabase sync failed',
      };
    }
  }

  return fetchSubmissions(config);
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
