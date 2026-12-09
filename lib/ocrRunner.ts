import { createWorker, OEM } from 'tesseract.js';
import { parseReceiptText, type ParsedReceiptData } from './receiptParser';
import type { OcrProgress } from './types';

export async function runReceiptOcr(
  canvas: HTMLCanvasElement,
  onProgress: (p: OcrProgress) => void
): Promise<ParsedReceiptData> {
  onProgress({ status: 'Initializing OCR engine…', progress: 0.05 });

  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    logger: (m) => {
      if (typeof m.progress === 'number') {
        onProgress({
          status: m.status || 'Recognizing text…',
          progress: m.progress,
        });
      }
    },
  });

  try {
    const result = await worker.recognize(canvas);
    const rawText = result.data.text || '';
    return parseReceiptText(rawText);
  } finally {
    await worker.terminate();
  }
}
