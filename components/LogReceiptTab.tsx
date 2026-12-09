'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileImage,
  Plus,
  QrCode,
  Receipt,
  ScanText,
  Share,
  Trash2,
} from 'lucide-react';
import {
  createSampleThermalReceiptFile,
  cropCanvasBottom,
  extractImageTimestamp,
  formatDateTimeLocal,
  preprocessReceiptImage,
} from '@/lib/imageProcessing';
import type { LookupSource } from '@/lib/barcodeLookup';
import { runReceiptOcr } from '@/lib/ocrRunner';
import type {
  CaptureType,
  ExposeCardPayload,
  OcrProgress,
  ReceiptLineItem,
  ReceiptSubmission,
} from '@/lib/types';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PrivacyCropCanvas } from './PrivacyCropCanvas';

interface Props {
  submissions: ReceiptSubmission[];
  onSubmitReceipt: (submission: ReceiptSubmission) => Promise<{
    saved: ReceiptSubmission;
    remoteError?: string;
  }>;
  onOpenExposeCard: (payload: ExposeCardPayload) => void;
}

function makeEmptyRow(shelfMismatch = false): ReceiptLineItem {
  return {
    id: crypto.randomUUID(),
    name: '',
    upc: '',
    chargedPrice: 0,
    shelfMismatch,
  };
}

export function LogReceiptTab({
  submissions,
  onSubmitReceipt,
  onOpenExposeCard,
}: Props) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preprocessMode, setPreprocessMode] = useState<'adaptive' | 'grayscale'>('adaptive');
  const [sensitivity, setSensitivity] = useState(0.14);
  const [processedCanvas, setProcessedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [cropRatioY, setCropRatioY] = useState(0.82);
  const [timestampSource, setTimestampSource] = useState<'exif' | 'file' | 'now'>('now');

  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<OcrProgress | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [rawOcrText, setRawOcrText] = useState('');
  const [showRawOcr, setShowRawOcr] = useState(false);

  // Barcode scanner target: null = closed, 'new' = append/fill blank row, string = target item.id
  const [scannerTargetId, setScannerTargetId] = useState<string | 'new' | null>(null);
  const [recentlyScannedId, setRecentlyScannedId] = useState<string | null>(null);

  const [captureType, setCaptureType] = useState<CaptureType>('receipt');
  const [storeChain, setStoreChain] = useState('');
  const [cityState, setCityState] = useState('');
  const [purchasedAt, setPurchasedAt] = useState(() => formatDateTimeLocal(new Date()));
  const [items, setItems] = useState<ReceiptLineItem[]>(() => [makeEmptyRow()]);

  const [submitting, setSubmitting] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState<ReceiptSubmission | null>(null);
  const [formMessage, setFormMessage] = useState<{
    type: 'info' | 'error' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!selectedFile) return;
    let cancelled = false;
    preprocessReceiptImage(selectedFile, {
      maxWidth: 1200,
      mode: preprocessMode,
      sensitivity,
    })
      .then((canvas) => {
        if (!cancelled) setProcessedCanvas(canvas);
      })
      .catch((err) => {
        if (!cancelled) {
          setOcrError(err instanceof Error ? err.message : 'Image preprocessing failed');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedFile, preprocessMode, sensitivity]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    setOcrError(null);
    setRawOcrText('');
    setLastSubmitted(null);
    setFormMessage(null);
    setCropRatioY(0.82);

    const ts = await extractImageTimestamp(file);
    setPurchasedAt(ts.isoLocal);
    setTimestampSource(ts.source);
  };

  const handleLoadSampleReceipt = async () => {
    const sample = await createSampleThermalReceiptFile();
    await handleFileSelected(sample);
  };

  const handleRunOcr = async () => {
    if (!processedCanvas) return;
    setOcrRunning(true);
    setOcrError(null);
    setOcrProgress({ status: 'Preparing cropped image…', progress: 0 });

    try {
      const cropped = cropCanvasBottom(processedCanvas, cropRatioY);
      const parsed = await runReceiptOcr(cropped, setOcrProgress);
      setRawOcrText(parsed.rawText);

      if (parsed.storeChain) setStoreChain(parsed.storeChain);
      if (parsed.cityState) setCityState(parsed.cityState);
      if (parsed.purchasedAt) setPurchasedAt(parsed.purchasedAt);

      if (parsed.items.length > 0) {
        setItems(parsed.items);
        setFormMessage({
          type: 'info',
          text: `Detected ${parsed.items.length} line item${parsed.items.length > 1 ? 's' : ''}. Review for OCR typos before submitting.`,
        });
      } else {
        setFormMessage({
          type: 'info',
          text: 'OCR finished, but no standard [ITEM ... PRICE] lines matched cleanly. Add rows below or inspect raw OCR text.',
        });
      }
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'OCR failed');
    } finally {
      setOcrRunning(false);
      setOcrProgress(null);
    }
  };

  const updateItem = (id: string, patch: Partial<ReceiptLineItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const addRow = () => {
    setItems((prev) => [...prev, makeEmptyRow(captureType === 'esl')]);
  };

  const removeRow = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
  };

  const formatLookupSource = (source?: LookupSource): string => {
    if (source === 'local-history') return ' from local price ledger';
    if (source === 'open-food-facts') return ' via Open Food Facts';
    if (source === 'offline-catalog') return ' from staple catalog';
    return '';
  };

  const handleApplyScannedProduct = (
    upc: string,
    productName?: string,
    source?: LookupSource
  ) => {
    let highlightedId: string | null = null;

    if (scannerTargetId === 'new') {
      const existingBlank = items.find(
        (it) => !it.name.trim() && !it.upc && it.chargedPrice === 0
      );
      if (existingBlank) {
        highlightedId = existingBlank.id;
        setItems((prev) =>
          prev.map((it) =>
            it.id === existingBlank.id
              ? {
                  ...it,
                  upc,
                  name: productName ?? it.name,
                }
              : it
          )
        );
      } else {
        const nextRow: ReceiptLineItem = {
          id: crypto.randomUUID(),
          name: productName ?? '',
          upc,
          chargedPrice: 0,
          shelfMismatch: captureType === 'esl',
        };
        highlightedId = nextRow.id;
        setItems((prev) => [...prev, nextRow]);
      }
    } else if (scannerTargetId) {
      highlightedId = scannerTargetId;
      setItems((prev) =>
        prev.map((it) =>
          it.id === scannerTargetId
            ? {
                ...it,
                upc,
                name: productName ?? it.name,
              }
            : it
        )
      );
    }

    if (highlightedId) {
      setRecentlyScannedId(highlightedId);
      setTimeout(() => {
        setRecentlyScannedId((cur) => (cur === highlightedId ? null : cur));
      }, 2400);
    }

    setFormMessage({
      type: productName ? 'success' : 'info',
      text: productName
        ? `Scanned UPC ${upc} and auto-filled "${productName}"${formatLookupSource(source)}.`
        : `Scanned UPC ${upc}. Enter the item name and charged price.`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMessage(null);

    const validItems = items
      .map((it) => ({
        ...it,
        name: it.name.trim(),
        upc: it.upc?.trim() || undefined,
        chargedPrice: Number(it.chargedPrice) || 0,
        shelfPrice:
          it.shelfMismatch && it.shelfPrice !== undefined && !Number.isNaN(Number(it.shelfPrice))
            ? Number(it.shelfPrice)
            : undefined,
      }))
      .filter((it) => it.name.length > 0 && it.chargedPrice > 0);

    if (!storeChain.trim()) {
      setFormMessage({
        type: 'error',
        text: 'Please enter a Store Chain Name before submitting.',
      });
      return;
    }
    if (validItems.length === 0) {
      setFormMessage({
        type: 'error',
        text: 'Please enter at least one line item with an item name and charged price greater than $0.00.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const submission: ReceiptSubmission = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        purchasedAt,
        storeChain: storeChain.trim(),
        cityState: cityState.trim() || 'Unspecified',
        captureType,
        items: validItems,
        source: 'local',
      };

      const res = await onSubmitReceipt(submission);
      setLastSubmitted(res.saved);
      setFormMessage({
        type: res.remoteError ? 'info' : 'success',
        text: res.remoteError
          ? `Saved locally (Supabase sync failed: ${res.remoteError})`
          : 'Submission saved to the ledger. Generate a shareable PNG Expose Card below.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const mismatchCount = items.filter((i) => i.shelfMismatch).length;

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Capture, Preprocessing & Privacy Crop */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              01. Capture & Privacy Crop
            </h2>
            <p className="text-xs text-slate-600">
              Preprocessed locally on canvas. Redact payment lines before OCR.
            </p>
          </div>

          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1"
            role="group"
            aria-label="Capture format"
          >
            <button
              type="button"
              onClick={() => setCaptureType('receipt')}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                captureType === 'receipt'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Receipt
            </button>
            <button
              type="button"
              onClick={() => setCaptureType('esl')}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                captureType === 'esl'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Shelf Tag (ESL)
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-900 transition-colors hover:border-slate-900 hover:bg-slate-100">
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Take Photo</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            />
          </label>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-900 transition-colors hover:border-slate-900 hover:bg-slate-100">
            <FileImage className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Upload Image</span>
            <input
              type="file"
              accept="image/*"
              data-testid="receipt-file-input"
              className="hidden"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            />
          </label>
        </div>

        {!processedCanvas && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <span className="text-xs text-slate-600">
              No receipt photo handy?
            </span>
            <button
              type="button"
              onClick={() => void handleLoadSampleReceipt()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load Sample Thermal Receipt</span>
            </button>
          </div>
        )}

        {processedCanvas && (
          <div className="space-y-4 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5" role="group" aria-label="Image filter mode">
                <button
                  type="button"
                  onClick={() => setPreprocessMode('adaptive')}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    preprocessMode === 'adaptive'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Thermal B&W
                </button>
                <button
                  type="button"
                  onClick={() => setPreprocessMode('grayscale')}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    preprocessMode === 'grayscale'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Grayscale
                </button>
              </div>

              {preprocessMode === 'adaptive' && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <span>Threshold</span>
                  <input
                    type="range"
                    min={5}
                    max={28}
                    value={Math.round(sensitivity * 100)}
                    onChange={(e) => setSensitivity(Number(e.target.value) / 100)}
                    aria-label="Adaptive contrast threshold"
                    className="w-24 accent-slate-900"
                  />
                </label>
              )}
            </div>

            <PrivacyCropCanvas
              processedCanvas={processedCanvas}
              cropRatioY={cropRatioY}
              onCropRatioChange={setCropRatioY}
            />

            <button
              type="button"
              onClick={() => void handleRunOcr()}
              disabled={ocrRunning}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              <ScanText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{ocrRunning ? 'Running In-Browser OCR…' : 'Run OCR on Cropped Image'}</span>
            </button>

            {ocrRunning && ocrProgress && (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex justify-between text-xs font-medium text-slate-700">
                  <span className="capitalize">{ocrProgress.status}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(ocrProgress.progress * 100)}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-amber-500 transition-all duration-150"
                    style={{ width: `${Math.round(ocrProgress.progress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {ocrError && (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900">
                {ocrError}
              </p>
            )}

            {rawOcrText && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowRawOcr((v) => !v)}
                  className="min-h-[36px] text-xs font-semibold text-slate-700 underline hover:text-slate-950"
                >
                  {showRawOcr ? 'Hide Raw OCR Text' : 'Inspect Raw OCR Text'}
                </button>
                {showRawOcr && (
                  <pre className="mt-2 max-h-44 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100">
                    {rawOcrText}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Right Column: Editable Receipt Table, Barcode Scan & Submit */}
      <div className="space-y-5 lg:col-span-7">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                02. Verify Store & Line Items
              </h2>
              <p className="text-xs text-slate-600">
                Edit OCR fields, scan physical UPC barcodes, or flag digital shelf-tag mismatches.
              </p>
            </div>
            {mismatchCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {mismatchCount} Shelf Mismatch{mismatchCount > 1 ? 'es' : ''} Flagged
                </span>
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-800">
                Store Chain *
              </span>
              <input
                type="text"
                required
                value={storeChain}
                onChange={(e) => setStoreChain(e.target.value)}
                placeholder="e.g. Kroger, Walmart"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-800">
                City, State
              </span>
              <input
                type="text"
                value={cityState}
                onChange={(e) => setCityState(e.target.value)}
                placeholder="e.g. Denver, CO"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span>Date & Time</span>
                <span className="font-mono text-[11px] font-normal text-slate-500">
                  {timestampSource}
                </span>
              </span>
              <input
                type="datetime-local"
                value={purchasedAt}
                onChange={(e) => setPurchasedAt(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </label>
          </div>

          {/* Line Items Toolbar */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Line Items ({items.length})
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setScannerTargetId('new')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>Scan Barcode</span>
                </button>
                <button
                  type="button"
                  onClick={addRow}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-900 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Row</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {items.map((item, idx) => {
                const overcharge =
                  item.shelfMismatch && item.shelfPrice !== undefined
                    ? item.chargedPrice - item.shelfPrice
                    : 0;
                const isRecentlyScanned = recentlyScannedId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`py-4 transition-colors ${
                      item.shelfMismatch
                        ? 'bg-red-50/50 px-3 -mx-3 rounded-lg'
                        : isRecentlyScanned
                        ? 'bg-emerald-50/70 px-3 -mx-3 rounded-lg'
                        : ''
                    }`}
                  >
                    <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                      <div className="sm:col-span-5">
                        <label className="block text-xs font-medium text-slate-700">
                          Item #{idx + 1} Name *
                        </label>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => updateItem(item.id, { name: e.target.value })}
                          placeholder="e.g. ORGANIC WHOLE MILK 1 GAL"
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-xs font-medium text-slate-700">
                          UPC Barcode (Optional)
                        </label>
                        <div className="mt-1 flex gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={item.upc ?? ''}
                            onChange={(e) => updateItem(item.id, { upc: e.target.value })}
                            placeholder="001111041660"
                            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setScannerTargetId(item.id)}
                            aria-label={`Scan barcode for item ${idx + 1}`}
                            title="Scan UPC barcode"
                            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
                          >
                            <QrCode className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-end gap-2 sm:col-span-3">
                        <div className="flex-1">
                          <label className="block text-xs font-medium text-slate-700">
                            Price ($) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.chargedPrice || ''}
                            onChange={(e) =>
                              updateItem(item.id, {
                                chargedPrice: Number.parseFloat(e.target.value) || 0,
                              })
                            }
                            placeholder="0.00"
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => removeRow(item.id)}
                          disabled={items.length <= 1}
                          aria-label={`Delete item ${idx + 1}`}
                          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition-colors hover:border-red-400 hover:text-red-600 disabled:opacity-35"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-semibold text-slate-900">
                        <input
                          type="checkbox"
                          checked={item.shelfMismatch}
                          onChange={(e) =>
                            updateItem(item.id, {
                              shelfMismatch: e.target.checked,
                              shelfPrice: e.target.checked ? item.shelfPrice ?? 0 : undefined,
                            })
                          }
                          className="h-4 w-4 accent-red-600"
                        />
                        <span>Shelf Tag Mismatch?</span>
                      </label>

                      {item.shelfMismatch && (
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="flex items-center gap-2 text-xs font-semibold text-red-900">
                            <span>Shelf Tag Price ($):</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.shelfPrice ?? ''}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  shelfPrice: Number.parseFloat(e.target.value) || 0,
                                })
                              }
                              placeholder="0.00"
                              className="min-h-[40px] w-24 rounded-lg border border-red-300 bg-white px-2.5 py-1 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-red-600 focus:outline-none"
                            />
                          </label>

                          {item.shelfPrice !== undefined && item.shelfPrice > 0 && (
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                overcharge > 0 ? 'text-red-700' : 'text-emerald-700'
                              }`}
                            >
                              {overcharge > 0 ? '+' : ''}${overcharge.toFixed(2)} diff
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {formMessage && (
            <p
              role={formMessage.type === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                formMessage.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : formMessage.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-slate-900'
              }`}
            >
              {formMessage.text}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitting ? 'Submitting…' : 'Submit Receipt / Shelf Log'}</span>
          </button>
        </form>

        {/* Post-Submit Expose Card Launcher */}
        {lastSubmitted && (
          <section className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Generate Shareable Expose Card (1080×1350 PNG)
            </h3>
            <p className="text-xs text-slate-700">
              Select any item from your logged submission to preview and download a PNG summary card:
            </p>
            <div className="flex flex-wrap gap-2">
              {lastSubmitted.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenExposeCard({ submission: lastSubmitted, item })}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    item.shelfMismatch
                      ? 'border-red-700 bg-red-600 text-white hover:bg-red-700'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Share className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.name}</span>
                  <span className="font-mono tabular-nums">${item.chargedPrice.toFixed(2)}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {scannerTargetId !== null && (
        <BarcodeScannerModal
          submissions={submissions}
          onApplyScannedProduct={handleApplyScannedProduct}
          onClose={() => setScannerTargetId(null)}
        />
      )}
    </div>
  );
}
