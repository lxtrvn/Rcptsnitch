'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { renderExposeCardCanvas } from '@/lib/exposeCard';
import type { ExposeCardPayload } from '@/lib/types';

interface Props {
  payload: ExposeCardPayload;
  onClose: () => void;
}

const emptySubscribe = () => () => {};

export function ExposeCardModal({ payload, onClose }: Props) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canShareFiles = useSyncExternalStore(
    emptySubscribe,
    () =>
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function',
    () => false
  );

  useEffect(() => {
    const full = renderExposeCardCanvas(payload);
    fullCanvasRef.current = full;

    const preview = previewCanvasRef.current;
    if (preview) {
      preview.width = full.width;
      preview.height = full.height;
      const ctx = preview.getContext('2d');
      ctx?.drawImage(full, 0, 0);
    }
  }, [payload]);

  const handleDownload = () => {
    const full = fullCanvasRef.current;
    if (!full) return;
    full.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeStore = (payload.submission.storeChain || 'store')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      a.href = url;
      a.download = `pricewatch-expose-${safeStore}-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  const handleNativeShare = async () => {
    const full = fullCanvasRef.current;
    if (!full) return;
    full.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'pricewatch-expose-card.png', { type: 'image/png' });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${payload.submission.storeChain} Price Report`,
            text: `${payload.item.name} charged $${payload.item.chargedPrice.toFixed(2)}`,
            files: [file],
          });
        }
      } catch {
        // User dismissed native share sheet
      }
    }, 'image/png');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expose-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h3 id="expose-modal-title" className="truncate text-sm font-bold text-slate-900">
              Shareable Expose Card (1080×1350 PNG)
            </h3>
            <p className="truncate text-xs text-slate-600">{payload.item.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expose card modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-900 p-4">
          <canvas
            ref={previewCanvasRef}
            data-testid="expose-card-canvas"
            className="mx-auto w-full max-w-[340px] rounded-lg shadow-lg"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          {canShareFiles && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Share</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 sm:flex-initial whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download Card PNG</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
