import { createNativeBarcodeDetector } from './barcodeLookup';

export type ScannerEngine = 'native' | 'zxing';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export interface CameraScannerSession {
  engine: ScannerEngine;
  hasTorch: boolean;
  setTorch: (enabled: boolean) => Promise<void>;
  stop: () => void;
}

export interface StartScannerOptions {
  videoElement: HTMLVideoElement;
  deviceId?: string;
  onDetected: (rawCode: string, engine: ScannerEngine) => void;
  onError?: (err: Error) => void;
}

/**
 * Lists available video input devices after camera permission is granted (or if labels are exposed).
 */
export async function listCameraDevices(): Promise<CameraDeviceInfo[]> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.enumerateDevices
  ) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, index) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${index + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * Starts a live camera barcode scanner session.
 * Prefers the browser's hardware-accelerated native BarcodeDetector API,
 * falling back seamlessly to @zxing/browser when BarcodeDetector is unavailable.
 */
export async function startCameraBarcodeScanner(
  options: StartScannerOptions
): Promise<CameraScannerSession> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    throw new Error(
      'Live camera access is unavailable in this browser context.'
    );
  }

  const videoConstraints: MediaTrackConstraints = options.deviceId
    ? {
        deviceId: { exact: options.deviceId },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      }
    : {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      };

  const stream = await navigator.mediaDevices.getUserMedia({
    video: videoConstraints,
    audio: false,
  });

  const videoEl = options.videoElement;
  videoEl.srcObject = stream;
  videoEl.setAttribute('playsinline', 'true');
  videoEl.muted = true;

  try {
    await videoEl.play();
  } catch {
    // Some browsers auto-play once metadata loads; continue cleanly
  }

  const videoTrack = stream.getVideoTracks()[0];
  let hasTorch = false;
  if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
    const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
      torch?: boolean;
    };
    hasTorch = Boolean(caps.torch);
  }

  const setTorch = async (enabled: boolean) => {
    if (!videoTrack || !hasTorch) return;
    try {
      await videoTrack.applyConstraints({
        advanced: [{ torch: enabled } as MediaTrackConstraintSet],
      });
    } catch {
      // Ignore unsupported torch state transitions
    }
  };

  let stopped = false;
  let rafId = 0;
  let zxingControls: { stop: () => void } | null = null;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    try {
      zxingControls?.stop();
    } catch {
      // Ignore ZXing stop errors
    }
    zxingControls = null;
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore track stop errors
      }
    }
    if (videoEl.srcObject === stream) {
      videoEl.srcObject = null;
    }
  };

  // 1. Try native BarcodeDetector first
  const detector = await createNativeBarcodeDetector();
  if (detector) {
    let lastAttemptAt = 0;
    let detectingFrame = false;

    const scanFrame = (timestamp: number) => {
      if (stopped) return;
      rafId = requestAnimationFrame(scanFrame);

      if (
        detectingFrame ||
        timestamp - lastAttemptAt < 110 ||
        videoEl.readyState < 2 ||
        videoEl.videoWidth === 0
      ) {
        return;
      }

      lastAttemptAt = timestamp;
      detectingFrame = true;

      detector
        .detect(videoEl)
        .then((barcodes) => {
          if (stopped) return;
          const match = barcodes.find((b) => b.rawValue?.trim());
          if (match?.rawValue) {
            const code = match.rawValue.trim();
            stop();
            options.onDetected(code, 'native');
          }
        })
        .catch(() => {
          // Transient frame read failures should not crash the scan loop
        })
        .finally(() => {
          detectingFrame = false;
        });
    };

    rafId = requestAnimationFrame(scanFrame);
    return {
      engine: 'native',
      hasTorch,
      setTorch,
      stop,
    };
  }

  // 2. Fallback to @zxing/browser over the same active MediaStream
  try {
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
      await Promise.all([import('@zxing/browser'), import('@zxing/library')]);

    if (stopped) {
      return { engine: 'zxing', hasTorch, setTorch, stop };
    }

    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
    ]);
    const reader = new BrowserMultiFormatReader(hints);

    zxingControls = await reader.decodeFromStream(stream, videoEl, (result) => {
      if (stopped || !result) return;
      const code = result.getText().trim();
      if (code) {
        stop();
        options.onDetected(code, 'zxing');
      }
    });

    if (stopped && zxingControls) {
      zxingControls.stop();
      zxingControls = null;
    }

    return {
      engine: 'zxing',
      hasTorch,
      setTorch,
      stop,
    };
  } catch (err) {
    stop();
    const error =
      err instanceof Error ? err : new Error('Failed to start barcode reader');
    options.onError?.(error);
    throw error;
  }
}

/**
 * Formats camera permission/hardware errors into concise user-facing guidance.
 */
export function formatCameraErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in your browser, or decode a barcode photo below.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera device was detected. Upload a barcode photo, test a sample UPC, or enter digits manually.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera is currently in use by another app. Close other camera apps and retry, or upload a photo.';
  }
  if (msg) {
    return `${msg} Use a barcode photo or manual UPC lookup below.`;
  }
  return 'Camera unavailable. Upload a barcode photo or enter UPC digits below.';
}
