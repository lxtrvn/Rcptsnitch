export interface SupabaseConfig {
  url: string;
  anonKey: string;
  enabled: boolean;
}

export interface ReceiptLineItem {
  id: string;
  name: string;
  upc?: string;
  chargedPrice: number;
  shelfMismatch: boolean;
  shelfPrice?: number;
}

export type CaptureType = 'receipt' | 'esl';

export interface ReceiptSubmission {
  id: string;
  createdAt: string;
  purchasedAt: string; // YYYY-MM-DDTHH:mm or ISO
  storeChain: string;
  cityState: string;
  captureType: CaptureType;
  items: ReceiptLineItem[];
  notes?: string;
  source: 'local' | 'supabase';
}

export interface OcrProgress {
  status: string;
  progress: number; // 0..1
}

export interface ExposeCardPayload {
  submission: ReceiptSubmission;
  item: ReceiptLineItem;
  previousPrice?: number;
  previousDate?: string;
}
