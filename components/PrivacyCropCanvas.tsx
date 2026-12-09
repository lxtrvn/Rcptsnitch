'use client';

import { useEffect, useRef } from 'react';
import { ShieldAlert } from 'lucide-react';

interface Props {
  processedCanvas: HTMLCanvasElement;
  cropRatioY: number; // 0.15..1.0
  onCropRatioChange: (ratio: number) => void;
}

export function PrivacyCropCanvas({
  processedCanvas,
  cropRatioY,
  onCropRatioChange,
}: Props) {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const target = displayCanvasRef.current;
    if (!target) return;

    target.width = processedCanvas.width;
    target.height = processedCanvas.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(processedCanvas, 0, 0);

    const cutY = Math.round(target.height * cropRatioY);

    if (cutY < target.height) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.34)';
      ctx.fillRect(0, cutY, target.width, target.height - cutY);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, cutY, target.width, target.height - cutY);
      ctx.clip();
      ctx.strokeStyle = 'rgba(185, 28, 28, 0.42)';
      ctx.lineWidth = Math.max(4, target.width * 0.008);
      const step = Math.max(24, target.width * 0.04);
      for (let x = -target.height; x < target.width + target.height; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, cutY);
        ctx.lineTo(x + (target.height - cutY), target.height);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(4, Math.round(target.width * 0.005));
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.moveTo(0, cutY);
    ctx.lineTo(target.width, cutY);
    ctx.stroke();
    ctx.setLineDash([]);

    const labelH = Math.max(32, Math.round(target.width * 0.042));
    const labelW = Math.min(target.width - 20, Math.round(target.width * 0.68));
    const labelY = Math.max(8, cutY - labelH - 6);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, labelY, labelW, labelH);

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(14, Math.round(labelH * 0.46))}px ui-monospace, monospace`;
    ctx.textBaseline = 'middle';
    ctx.fillText('PRIVACY CUTOFF (BELOW CROPPED)', 20, labelY + labelH / 2);
  }, [processedCanvas, cropRatioY]);

  const updateFromPointer = (clientY: number) => {
    const el = displayCanvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = (clientY - rect.top) / rect.height;
    onCropRatioChange(Math.min(1, Math.max(0.15, Number(ratio.toFixed(3)))));
  };

  const keptPercent = Math.round(cropRatioY * 100);
  const redactedPercent = 100 - keptPercent;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ShieldAlert className="h-4 w-4 text-red-600" aria-hidden="true" />
          <span>Privacy Crop Slider</span>
        </div>
        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
          Keeping top {keptPercent}% · Cropping bottom {redactedPercent}%
        </span>
      </div>

      <p className="text-xs leading-relaxed text-slate-600">
        Drag the red cutoff line upward (or adjust the slider) above your payment card digits,
        loyalty ID, and cashier info below the <strong className="text-slate-900">TOTAL</strong> line.
      </p>

      <div className="py-1">
        <div className="mb-1 flex justify-between text-xs font-medium text-slate-600">
          <span>Crop Higher (15%)</span>
          <span>Full Height (100%)</span>
        </div>
        <input
          type="range"
          min={15}
          max={100}
          step={1}
          value={keptPercent}
          onChange={(e) => onCropRatioChange(Number(e.target.value) / 100)}
          aria-label="Privacy bottom crop cutoff percentage"
          data-testid="privacy-crop-slider"
          className="h-6 w-full cursor-pointer accent-red-600"
        />
      </div>

      <div className="relative flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2">
        <canvas
          ref={displayCanvasRef}
          data-testid="privacy-crop-canvas"
          data-crop-ratio={cropRatioY.toFixed(2)}
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromPointer(e.clientY);
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          className="block max-h-[380px] w-auto max-w-full touch-none cursor-ns-resize select-none rounded shadow-xs"
        />
      </div>
    </div>
  );
}
