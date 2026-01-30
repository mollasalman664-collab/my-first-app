
export interface ImageState {
  originalUrl: string | null;
  editedUrl: string | null;
  mimeType: string;
  base64: string | null;
}

export interface ProcessingOptions {
  width: number;
  height: number;
  maxFileSizeKb: number;
  format: 'image/jpeg' | 'image/png';
}

export enum AppStatus {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  AI_PROCESSING = 'AI_PROCESSING',
  EXPORTING = 'EXPORTING',
  ERROR = 'ERROR'
}
