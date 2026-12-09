'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  LineChart,
  RotateCcw,
  Search,
  Share,
  Trash2,
} from 'lucide-react';
import { findPriorLoggedPrice, normalizeItemKey } from '@/lib/analytics';
import { exportSubmissionsAsCsv, exportSubmissionsAsJson } from '@/lib/exportData';
import type { ExposeCardPayload, ReceiptSubmission } from '@/lib/types';
import { PriceHistoryChart } from './PriceHistoryChart';

interface Props {
  submissions: ReceiptSubmission[];
  onOpenExposeCard: (payload: ExposeCardPayload) => void;
  onResetStarter: () => void;
  onClearLocal: () => void;
}

export function PriceFeedTab({
  submissions,
  onOpenExposeCard,
  onResetStarter,
  onClearLocal,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [mismatchOnly, setMismatchOnly] = useState(false);
  const [storeFilter, setStoreFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'overcharge' | 'price'>('newest');

  const [chartItemKey, setChartItemKey] = useState('');
  const [chartStoreFilter, setChartStoreFilter] = useState('ALL');

  const storeList = useMemo(() => {
    const s = new Set<string>();
    for (const sub of submissions) {
      if (sub.storeChain) s.add(sub.storeChain);
    }
    return Array.from(s).sort();
  }, [submissions]);

  const feedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = submissions.flatMap((sub) =>
      sub.items.map((item) => {
        const overcharge =
          item.shelfMismatch && item.shelfPrice !== undefined
            ? item.chargedPrice - item.shelfPrice
            : 0;
        return { submission: sub, item, overcharge };
      })
    );

    const filtered = rows.filter(({ submission, item }) => {
      if (mismatchOnly && !item.shelfMismatch) return false;
      if (storeFilter !== 'ALL' && submission.storeChain !== storeFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.upc && item.upc.toLowerCase().includes(q)) ||
        submission.storeChain.toLowerCase().includes(q) ||
        submission.cityState.toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'overcharge') return b.overcharge - a.overcharge;
      if (sortBy === 'price') return b.item.chargedPrice - a.item.chargedPrice;
      return (
        new Date(b.submission.purchasedAt).getTime() -
        new Date(a.submission.purchasedAt).getTime()
      );
    });
  }, [submissions, searchQuery, mismatchOnly, storeFilter, sortBy]);

  return (
    <div className="space-y-6">
      {/* Summary & Export Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Crowdsourced Price Ledger
          </h2>
          <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
            {submissions.length} receipts · {feedRows.length} matching items
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => exportSubmissionsAsJson(submissions)}
            disabled={submissions.length === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => exportSubmissionsAsCsv(submissions)}
            disabled={submissions.length === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Price History Chart */}
      <PriceHistoryChart
        submissions={submissions}
        selectedItemKey={chartItemKey}
        selectedStoreFilter={chartStoreFilter}
        onSelectItemKey={setChartItemKey}
        onSelectStoreFilter={setChartStoreFilter}
      />

      {/* Search, Filters & Itemized Ledger */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="space-y-3 border-b border-slate-200 pb-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item name, UPC barcode, store chain, or city…"
              aria-label="Search price feed"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-10 pr-3 text-sm font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900">
              <input
                type="checkbox"
                checked={mismatchOnly}
                onChange={(e) => setMismatchOnly(e.target.checked)}
                className="h-4 w-4 accent-red-600"
              />
              <span>Shelf Mismatches Only</span>
            </label>

            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              aria-label="Filter by store chain"
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="ALL">All Chains</option>
              {storeList.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'overcharge' | 'price')}
              aria-label="Sort results"
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="newest">Sort: Newest</option>
              <option value="overcharge">Sort: Largest Overcharge</option>
              <option value="price">Sort: Highest Price</option>
            </select>
          </div>
        </div>

        {/* Clean hairline-divided feed items (no pill sandwiches or nested cards) */}
        {feedRows.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-600">
            No matching submissions found. Clear your filters or log a new receipt.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {feedRows.map(({ submission, item, overcharge }) => {
              const prior = findPriorLoggedPrice(submissions, submission, item.name);

              return (
                <article
                  key={`${submission.id}-${item.id}`}
                  className="py-4 first:pt-4 last:pb-1"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        <span className="font-bold text-slate-900">
                          {submission.storeChain}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{submission.cityState}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(submission.purchasedAt).toLocaleDateString()}
                        </span>
                      </div>

                      <h4 className="text-base font-bold text-slate-950 break-words">{item.name}</h4>
                      {item.shelfMismatch && (
                        <p className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Shelf Tag Mismatch</span>
                        </p>
                      )}
                      {item.upc && (
                        <p className="font-mono text-xs text-slate-500">UPC {item.upc}</p>
                      )}
                    </div>

                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-lg font-bold text-slate-950 sm:text-xl">
                        ${item.chargedPrice.toFixed(2)}
                      </div>
                      {item.shelfMismatch && item.shelfPrice !== undefined && (
                        <div className="text-xs font-semibold text-red-700">
                          Shelf ${item.shelfPrice.toFixed(2)} ({overcharge >= 0 ? '+' : ''}$
                          {overcharge.toFixed(2)})
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setChartItemKey(normalizeItemKey(item.name));
                        setChartStoreFilter(submission.storeChain);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950"
                    >
                      <LineChart className="h-4 w-4" aria-hidden="true" />
                      <span>Plot Price History</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenExposeCard({
                          submission,
                          item,
                          previousPrice: prior?.price,
                          previousDate: prior?.date,
                        })
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Share className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Expose Card PNG</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="flex flex-wrap items-center justify-end gap-2 text-xs">
        <button
          type="button"
          onClick={onResetStarter}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 transition-colors hover:bg-slate-100"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Restore Starter Data</span>
        </button>
        <button
          type="button"
          onClick={onClearLocal}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 transition-colors hover:bg-red-50"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Clear Local Cache</span>
        </button>
      </footer>
    </div>
  );
}
