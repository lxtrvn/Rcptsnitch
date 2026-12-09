'use client';

import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Receipt } from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import {
  clearLocalSubmissions,
  fetchSubmissions,
  loadSupabaseConfig,
  resetStarterData,
  retrySupabaseSync,
  saveSubmission,
  saveSupabaseConfig,
} from '@/lib/storage';
import type { ExposeCardPayload, ReceiptSubmission, SupabaseConfig } from '@/lib/types';
import { ExposeCardModal } from './ExposeCardModal';
import { LogReceiptTab } from './LogReceiptTab';
import { PriceFeedTab } from './PriceFeedTab';
import { SupabaseConfigBar } from './SupabaseConfigBar';

type ActiveTab = 'log' | 'feed';

export function PriceWatchApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('log');
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>({
    url: '',
    anonKey: '',
    enabled: false,
  });
  const [submissions, setSubmissions] = useState<ReceiptSubmission[]>([]);
  const [remoteError, setRemoteError] = useState<string | undefined>();
  const [exposePayload, setExposePayload] = useState<ExposeCardPayload | null>(null);

  const refreshFeed = useCallback(async (cfg: SupabaseConfig) => {
    const res = await fetchSubmissions(cfg);
    setSubmissions(res.submissions);
    setRemoteError(res.remoteError);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const cfg = loadSupabaseConfig();
      const res = await fetchSubmissions(cfg);
      if (cancelled) return;
      setSupabaseConfig(cfg);
      setSubmissions(res.submissions);
      setRemoteError(res.remoteError);
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleConfigChange = (next: SupabaseConfig) => {
    saveSupabaseConfig(next);
    setSupabaseConfig(next);
    void refreshFeed(next);
  };

  const handleRetrySync = async () => {
    const res = await retrySupabaseSync(supabaseConfig);
    setSubmissions(res.submissions);
    setRemoteError(res.remoteError);
  };

  const handleSubmitReceipt = async (submission: ReceiptSubmission) => {
    const res = await saveSubmission(submission, supabaseConfig);
    setRemoteError(res.remoteError);
    setSubmissions((prev) => [res.saved, ...prev]);
    return res;
  };

  const handleResetStarter = () => {
    const seeded = resetStarterData();
    setSubmissions(seeded);
  };

  const handleClearLocal = () => {
    clearLocalSubmissions();
    setSubmissions([]);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-50 text-slate-900">
        {/* Top Optional Supabase Configuration Panel */}
        <SupabaseConfigBar
          config={supabaseConfig}
          onChange={handleConfigChange}
          onRetrySync={handleRetrySync}
          remoteError={remoteError}
        />

        {/* Compact Sticky Header (<= 56px on mobile, obeying 15% sticky height cap) */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <a
              href="#top"
              className="text-lg font-extrabold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
            >
              PriceWatch
            </a>

            <nav className="flex items-center gap-2" aria-label="Primary sections">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('log');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={activeTab === 'log' ? 'page' : undefined}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                  activeTab === 'log'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Log Receipt</span>
                <span className="hidden sm:inline">Log Receipt / Shelf Tag</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('feed');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={activeTab === 'feed' ? 'page' : undefined}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                  activeTab === 'feed'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">Price Feed ({submissions.length})</span>
              </button>
            </nav>
          </div>
        </header>

        {/* Main Workspace */}
        <main id="top" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 text-balance sm:text-3xl">
                {activeTab === 'log'
                  ? 'Log a Grocery Receipt or Digital Shelf Tag'
                  : 'Public Price Feed & Surge Tracker'}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {activeTab === 'log'
                  ? 'Crop sensitive payment details, scan product barcodes, and extract line items with in-browser OCR.'
                  : 'Search crowdsourced grocery prices, spot shelf-tag mismatches, and export the dataset.'}
              </p>
            </div>
          </div>

          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'log' ? (
              <LogReceiptTab
                submissions={submissions}
                onSubmitReceipt={handleSubmitReceipt}
                onOpenExposeCard={setExposePayload}
              />
            ) : (
              <PriceFeedTab
                submissions={submissions}
                onOpenExposeCard={setExposePayload}
                onResetStarter={handleResetStarter}
                onClearLocal={handleClearLocal}
              />
            )}
          </motion.div>
        </main>

        {exposePayload && (
          <ExposeCardModal
            payload={exposePayload}
            onClose={() => setExposePayload(null)}
          />
        )}
      </div>
    </MotionConfig>
  );
}
