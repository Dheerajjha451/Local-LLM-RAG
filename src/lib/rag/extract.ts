import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { createWorker } from 'tesseract.js';
import { decodeText } from '@/lib/rag/text';

export async function extractText(file: File): Promise<string> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = file.name.toLowerCase().split('.').pop();
  if (['txt', 'md', 'csv', 'json'].includes(ext || '')) return decodeText(bytes);
  if (ext === 'pdf') {
    const pdf = (await import('pdf-parse')).default;
    const result = await pdf(bytes);
    if (!result.text.trim())
      throw new Error('No selectable text found in this PDF. OCR scanned pages before uploading.');
    return result.text;
  }
  if (ext === 'docx') return (await mammoth.extractRawText({ buffer: bytes })).value;
  if (['xlsx', 'xls'].includes(ext || '')) {
    const book = XLSX.read(bytes, { type: 'buffer' });
    return book.SheetNames.map(
      (name) => `Sheet: ${name}\n${XLSX.utils.sheet_to_csv(book.Sheets[name])}`,
    ).join('\n\n');
  }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext || '')) {
    const worker = await createWorker('eng');
    try {
      return (await worker.recognize(bytes)).data.text;
    } finally {
      await worker.terminate();
    }
  }
  throw new Error(
    'Unsupported file type. Use PDF, DOCX, TXT, Markdown, CSV, JSON, XLSX, PNG, JPG or WEBP.',
  );
}
