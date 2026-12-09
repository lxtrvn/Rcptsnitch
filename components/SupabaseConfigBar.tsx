'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  PlugZap,
  RefreshCw,
} from 'lucide-react';
import { testSupabaseConnection } from '@/lib/storage';
import type { SupabaseConfig } from '@/lib/types';

interface Props {
  config: SupabaseConfig;
  onChange: (next: SupabaseConfig) => void;
  onRetrySync?: () => Promise<void>;
  remoteError?: string;
}

export const SUPABASE_SQL = `create table if not exists public.receipt_submissions (
  id text primary key,
  created_at timestamptz not null default now(),
  purchased_at text not null,
  store_chain text not null,
  city_state text not null,
  capture_type text not null,
  items jsonb not null,
  notes text
);
grant usage on schema public to anon, authenticated;
grant select, insert on public.receipt_submissions to anon, authenticated;
alter table public.receipt_submissions enable row level security;
drop policy if exists "Public read" on public.receipt_submissions;
create policy "Public read" on public.receipt_submissions
  for select to anon, authenticated using (true);
drop policy if exists "Public insert" on public.receipt_submissions;
create policy "Public insert" on public.receipt_submissions
  for insert to anon, authenticated with check (true);`;

export function SupabaseConfigBar({
  config,
  onChange,
  onRetrySync,
  remoteError,
}: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(config.url);
  const [anonKey, setAnonKey] = useState(config.anonKey);
  const [copiedSql, setCopiedSql] = useState(false);
  const [testStatus, setTestStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setUrl(config.url);
        setAnonKey(config.anonKey);
        setTestStatus(null);
      }
      return next;
    });
  };

  const handleSave = (enabled: boolean) => {
    setTestStatus(null);
    onChange({
      url: url.trim(),
      anonKey: anonKey.trim(),
      enabled: enabled && Boolean(url.trim() && anonKey.trim()),
    });
    setOpen(false);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestStatus(null);
    const res = await testSupabaseConnection(url, anonKey);
    setTestStatus(res);
    setTesting(false);
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(SUPABASE_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  const handleRetrySync = async () => {
    if (!onRetrySync || retrying) return;
    setRetrying(true);
    try {
      await onRetrySync();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-700">
          <Database
            className="h-4 w-4 shrink-0 text-slate-600"
            aria-hidden="true"
          />
          <span className="truncate font-medium">
            {config.enabled ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                Supabase Sync Active
              </span>
            ) : (
              <span>Storage: Local Browser (localStorage)</span>
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={open}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <span>{open ? 'Close Sync Config' : 'Configure Supabase'}</span>
          {open ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {remoteError && (
        <div className="mx-auto max-w-6xl px-4 pb-2.5 sm:px-6">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
          >
            <p className="min-w-0 flex-1 font-medium leading-relaxed">
              Sync warning (using local browser fallback): {remoteError}
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-900 transition-colors hover:bg-red-100 whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copiedSql ? 'Copied Fix SQL' : 'Copy Fix SQL'}</span>
              </button>
              {onRetrySync && (
                <button
                  type="button"
                  onClick={() => void handleRetrySync()}
                  disabled={retrying}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{retrying ? 'Syncing…' : 'Retry Sync'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {open && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-4 sm:px-6">
          <div className="mx-auto max-w-6xl space-y-3">
            <p className="text-xs leading-relaxed text-slate-700">
              Runs completely offline in{' '}
              <code className="font-mono font-semibold">localStorage</code> by
              default. To sync crowdsourced submissions with your own Supabase
              table, run the SQL schema (including{' '}
              <code className="font-mono font-semibold">GRANT SELECT, INSERT</code>{' '}
              for <code className="font-mono font-semibold">anon</code>) in
              Supabase SQL Editor and enter your Project URL and Anon Key below.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-800">
                  Supabase Project URL
                </span>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://your-project.supabase.co"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-800">
                  Supabase Anon Key
                </span>
                <input
                  type="password"
                  value={anonKey}
                  onChange={(e) => setAnonKey(e.target.value)}
                  placeholder="eyJhbGciOi..."
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>
            </div>

            {testStatus && (
              <p
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  testStatus.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {testStatus.message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing || !url.trim() || !anonKey.trim()}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                >
                  <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{testing ? 'Testing…' : 'Test Connection'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={!url.trim() || !anonKey.trim()}
                  className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  Save & Enable Sync
                </button>

                {config.enabled && (
                  <button
                    type="button"
                    onClick={() => handleSave(false)}
                    className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    Use Local-Only
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copiedSql ? 'Copied SQL Schema' : 'Copy SQL Schema'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
