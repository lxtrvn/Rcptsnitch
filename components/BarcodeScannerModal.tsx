'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FileImage,
  Flashlight,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  StopCircle,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  createSampleUpcBarcodeFile,
  decodeBarcodeFromFile,
  lookupProductByUpc,
  normalizeUpcCode,
  type LookupSource,
} from '@/lib/barcodeLookup';
import {
  formatCameraErrorMessage,
  listCameraDevices,
  startCameraBarcodeScanner,
  type CameraDeviceInfo,
  type CameraScannerSession,
  type ScannerEngine,
} from '@/lib/barcodeScanner';
import type { ReceiptSubmission } from '@/lib/types';

interface Props {
  submissions: ReceiptSubmission[];
  onApplyScannedProduct: (
    upc: string,
    productName?: string,
    source?: LookupSource
  ) => void;
  onClose: () => void;
}

export function BarcodeScannerModal({
  submissions,
  onApplyScannedProduct,
  onClose,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<CameraScannerSession | null>(null);
  const attemptIdRef = useRef(0);
  const mountedRef = useRef(true);
  const resolvingRef = useRef(false);

  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [activeEngine, setActiveEngine] = useState<ScannerEngine | null>(null);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [cameraNoticeTone, setCameraNoticeTone] = useState<'info' | 'error'>(
    'info'
  );
  const [devices, setDevices] = useState<CameraDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(
    undefined
  );
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [manualUpc, setManualUpc] = useState('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lookingUp, setLookingUp] = useState(false);
  const [unmatchedUpc, setUnmatchedUpc] = useState<string | null>(null);
  const [customItemName, setCustomItemName] = useState('');

  const stopCamera = useCallback(() => {
    attemptIdRef.current += 1;
    try {
      sessionRef.current?.stop();
    } catch {
      // Ignore cleanup errors
    }
    sessionRef.current = null;
    if (mountedRef.current) {
      setCameraStarting(false);
      setCameraActive(false);
      setActiveEngine(null);
      setHasTorch(false);
      setTorchOn(false);
    }
  }, []);

  const handleResolvedBarcode = useCallback(
    async (rawCode: string, engineLabel?: ScannerEngine) => {
      if (resolvingRef.current) return;
      const cleaned = normalizeUpcCode(rawCode) || rawCode.trim();
      if (!cleaned) {
        setStatusMessage('No valid barcode digits found.');
        return;
      }

      resolvingRef.current = true;
      stopCamera();
      setManualUpc(cleaned);
      setUnmatchedUpc(null);
      setLookingUp(true);
      setStatusMessage(
        `Detected ${cleaned}${
          engineLabel === 'native'
            ? ' (BarcodeDetector)'
            : engineLabel === 'zxing'
            ? ' (ZXing)'
            : ''
        }. Looking up product name…`
      );

      try {
        const lookup = await lookupProductByUpc(cleaned, submissions);
        if (!mountedRef.current) return;

        if (lookup.name) {
          onApplyScannedProduct(lookup.upc, lookup.name, lookup.source);
          onClose();
        } else {
          setUnmatchedUpc(lookup.upc);
          setCustomItemName('');
          setStatusMessage(
            `Scanned UPC ${lookup.upc}. No database match found — enter the item name below or apply the UPC directly.`
          );
        }
      } finally {
        if (mountedRef.current) {
          setLookingUp(false);
        }
        resolvingRef.current = false;
      }
    },
    [onApplyScannedProduct, onClose, stopCamera, submissions]
  );

  const startLiveCamera = useCallback(
    async (overrideDeviceId?: string) => {
      const videoEl = videoRef.current;
      if (!videoEl) return;

      stopCamera();
      const attemptId = ++attemptIdRef.current;
      setCameraStarting(true);
      setCameraNotice(null);
      setUnmatchedUpc(null);

      try {
        const session = await startCameraBarcodeScanner({
          videoElement: videoEl,
          deviceId: overrideDeviceId ?? selectedDeviceId,
          onDetected: (code, engine) => {
            void handleResolvedBarcode(code, engine);
          },
          onError: (err) => {
            if (!mountedRef.current || attemptId !== attemptIdRef.current) return;
            setCameraNoticeTone('error');
            setCameraNotice(formatCameraErrorMessage(err));
          },
        });

        if (!mountedRef.current || attemptId !== attemptIdRef.current) {
          session.stop();
          return;
        }

        sessionRef.current = session;
        setCameraStarting(false);
        setCameraActive(true);
        setActiveEngine(session.engine);
        setHasTorch(session.hasTorch);
        setStatusMessage(
          session.engine === 'native'
            ? 'Camera live using native BarcodeDetector. Align barcode inside the frame.'
            : 'Camera live using ZXing reader. Align barcode inside the frame.'
        );

        const available = await listCameraDevices();
        if (mountedRef.current && attemptId === attemptIdRef.current) {
          setDevices(available);
        }
      } catch (err) {
        if (!mountedRef.current || attemptId !== attemptIdRef.current) return;
        setCameraStarting(false);
        setCameraActive(false);
        const errName = err instanceof Error ? err.name : '';
        setCameraNoticeTone(
          errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
            ? 'info'
            : 'error'
        );
        setCameraNotice(formatCameraErrorMessage(err));
      }
    },
    [handleResolvedBarcode, selectedDeviceId, stopCamera]
  );

  useEffect(() => {
    mountedRef.current = true;
    const initTimer = window.setTimeout(() => {
      if (!mountedRef.current) return;
      if (
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia)
      ) {
        void startLiveCamera();
      } else {
        setCameraNoticeTone('info');
        setCameraNotice(
          'Live camera access is unavailable in this browser context. Decode a barcode photo or enter UPC digits below.'
        );
      }
    }, 0);

    return () => {
      window.clearTimeout(initTimer);
      mountedRef.current = false;
      stopCamera();
    };
    // Intentionally run once on mount to initialize camera stream cleanly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, stopCamera]);

  const handleCycleCamera = async () => {
    if (devices.length < 2) return;
    const currentIdx = devices.findIndex(
      (d) => d.deviceId === selectedDeviceId
    );
    const nextDevice = devices[(currentIdx + 1) % devices.length];
    setSelectedDeviceId(nextDevice.deviceId);
    await startLiveCamera(nextDevice.deviceId);
  };

  const handleToggleTorch = async () => {
    if (!sessionRef.current || !hasTorch) return;
    const next = !torchOn;
    await sessionRef.current.setTorch(next);
    setTorchOn(next);
  };

  const handleDecodeImageFile = async (file: File | undefined) => {
    if (!file) return;
    stopCamera();
    setCameraNotice(null);
    setUnmatchedUpc(null);
    setStatusMessage('Decoding barcode from image…');
    const decoded = await decodeBarcodeFromFile(file);
    if (!decoded) {
      setStatusMessage(
        'Could not detect a UPC or EAN barcode in that image. Crop closer or enter digits manually.'
      );
      return;
    }
    await handleResolvedBarcode(decoded.code, decoded.engine);
  };

  const handleSampleBarcodeScan = async () => {
    const file = await createSampleUpcBarcodeFile('04900002890');
    await handleDecodeImageFile(file);
  };

  const handleManualLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUpc.trim()) return;
    await handleResolvedBarcode(manualUpc);
  };

  const handleApplyUnmatched = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unmatchedUpc) return;
    onApplyScannedProduct(
      unmatchedUpc,
      customItemName.trim() || undefined,
      'not-found'
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <QrCode
              className="h-5 w-5 shrink-0 text-slate-900"
              aria-hidden="true"
            />
            <h3
              id="barcode-modal-title"
              className="truncate text-sm font-bold text-slate-900"
            >
              Scan Product Barcode
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close barcode scanner"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Live camera preview & viewfinder */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
            <div className={cameraActive ? 'relative' : 'hidden'}>
              <video
                ref={videoRef}
                muted
                playsInline
                className="h-56 w-full object-cover"
              />
              {/* Clean viewfinder guide overlay */}
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
                aria-hidden="true"
              >
                <div className="relative h-28 w-full max-w-[260px] rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]">
                  <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-amber-400/90" />
                </div>
              </div>
              {activeEngine && (
                <div className="pointer-events-none absolute left-2.5 top-2.5 rounded-md bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-slate-100">
                  {activeEngine === 'native'
                    ? 'Native BarcodeDetector'
                    : 'ZXing Reader'}
                </div>
              )}
            </div>

            {!cameraActive && (
              <div className="flex flex-col items-center justify-center gap-3 px-4 py-7 text-center text-white">
                {cameraStarting ? (
                  <>
                    <Loader2
                      className="h-8 w-8 animate-spin text-amber-400"
                      aria-hidden="true"
                    />
                    <p className="text-xs text-slate-300">
                      Requesting camera access…
                    </p>
                  </>
                ) : (
                  <>
                    <Camera
                      className="h-8 w-8 text-slate-400"
                      aria-hidden="true"
                    />
                    <p className="text-xs leading-relaxed text-slate-300">
                      Scan a UPC-A or EAN-13 barcode with your camera or decode
                      from an image file.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => void startLiveCamera()}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        <span>Start Camera Scanner</span>
                      </button>
                      <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 whitespace-nowrap">
                        <FileImage className="h-4 w-4" aria-hidden="true" />
                        <span>Decode Barcode Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          data-testid="barcode-file-input"
                          className="hidden"
                          onChange={(e) => {
                            void handleDecodeImageFile(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>
            )}

            {cameraActive && (
              <div className="flex items-center justify-center gap-2 border-t border-slate-800 bg-slate-900 px-3 py-2.5">
                {hasTorch && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    aria-pressed={torchOn}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      torchOn
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                    }`}
                  >
                    <Flashlight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{torchOn ? 'Light On' : 'Light'}</span>
                  </button>
                )}

                {devices.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleCycleCamera()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Switch Camera</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  <StopCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Stop Camera</span>
                </button>
              </div>
            )}
          </div>

          {cameraNotice && (
            <p
              role={cameraNoticeTone === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                cameraNoticeTone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {cameraNotice}
            </p>
          )}

          {/* Unmatched UPC fallback input */}
          {unmatchedUpc ? (
            <form
              onSubmit={handleApplyUnmatched}
              className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">
                  Scanned UPC
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {unmatchedUpc}
                </span>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-800">
                  Item Name (Optional — or enter later in row)
                </span>
                <input
                  type="text"
                  autoFocus
                  value={customItemName}
                  onChange={(e) => setCustomItemName(e.target.value)}
                  placeholder="e.g. ORGANIC OAT MILK 64 OZ"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Apply to Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnmatchedUpc(null);
                    void startLiveCamera();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
                >
                  Scan Another
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleManualLookup} className="space-y-2">
              <label className="block text-xs font-semibold text-slate-800">
                Or enter UPC / EAN digits to auto-fill item name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={manualUpc}
                  onChange={(e) => setManualUpc(e.target.value)}
                  placeholder="e.g. 001111041660"
                  className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={lookingUp || !manualUpc.trim()}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  {lookingUp ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Search className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Lookup UPC</span>
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <p className="min-w-0 flex-1 text-xs leading-relaxed text-slate-600">
              {statusMessage || 'Need a quick test without a physical package?'}
            </p>
            <button
              type="button"
              onClick={() => void handleSampleBarcodeScan()}
              disabled={lookingUp}
              className="min-h-[44px] shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
            >
              Test Sample UPC
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
