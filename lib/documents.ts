import { ApiError, apiJson } from './api';

// Client side of the ComPDF step: the file goes to our server, which calls ComPDF with the
// key it holds and returns the document text.

export const ACCEPTED_DOCUMENTS = '.pdf,.png,.jpg,.jpeg,.bmp,application/pdf,image/png,image/jpeg,image/bmp';
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export interface ParsedDocument {
  text: string;
  truncated: boolean;
  pages: number | null;
  taskId: string | null;
}

const TYPE_BY_EXT: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', bmp: 'image/bmp' };

export const documentContentType = (file: File) =>
  file.type && Object.values(TYPE_BY_EXT).includes(file.type) ? file.type : TYPE_BY_EXT[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? '';

// About 300 dpi for an A4 page: plenty for OCR, and a fraction of a phone photo's size.
const MAX_IMAGE_SIDE = 3000;

/** Re-encodes a photo as an upright JPEG that fits the upload limit; null when the browser cannot read it. */
const shrinkImage = async (file: File): Promise<File | null> => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bitmap) return null;
  const canvas = document.createElement('canvas');
  try {
    for (let side = MAX_IMAGE_SIDE; side >= 1000; side *= 0.75) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#fff'; // JPEG has no transparency
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (blob && blob.size <= MAX_UPLOAD_BYTES) return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.jpg`, { type: 'image/jpeg' });
    }
    return null;
  } finally {
    bitmap.close();
  }
};

/** Checks a chosen file and gets it ready to upload: photos that are too large or in another format are converted. */
export const prepareDocument = async (file: File): Promise<File> => {
  const type = documentContentType(file);
  if (type && file.size <= MAX_UPLOAD_BYTES) return file;
  if (type === 'application/pdf') throw new ApiError('payload_too_large', 413);
  const image = type || file.type.startsWith('image/') || /\.(heic|heif|webp)$/i.test(file.name) ? await shrinkImage(file) : null;
  if (!image) throw new ApiError('unsupported_document', 415);
  return image;
};

const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

const POLL_MS = 2500;
const GIVE_UP_MS = 3 * 60 * 1000;

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const id = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
});

/**
 * Uploads the file, then polls until ComPDF is done. Long documents take 30-60 s, so the work runs
 * as a ComPDF async task and each request stays short. onTick reports elapsed seconds.
 */
export const parseDocument = async (file: File, opts: { signal?: AbortSignal; onTick?: (seconds: number) => void } = {}): Promise<ParsedDocument> => {
  const started = Date.now();
  const { task } = await apiJson<{ task: string }>('/api/documents/parse', {
    method: 'POST',
    body: JSON.stringify({ fileName: file.name, contentType: documentContentType(file), dataBase64: await toBase64(file) }),
    signal: opts.signal,
  });
  for (;;) {
    await wait(POLL_MS, opts.signal);
    opts.onTick?.(Math.round((Date.now() - started) / 1000));
    const r = await apiJson<{ status: 'processing' } | ({ status: 'done' } & ParsedDocument)>(
      `/api/documents/parse?task=${encodeURIComponent(task)}`, { signal: opts.signal },
    );
    if (r.status === 'done') return r;
    if (Date.now() - started > GIVE_UP_MS) throw new ApiError('compdf_timeout', 504);
  }
};
