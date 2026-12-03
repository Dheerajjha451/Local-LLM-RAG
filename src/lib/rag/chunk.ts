/**
 * all-minilm is a compact local embedding model with a short context window.
 * These character bounds leave room for tokenization variance while preserving overlap.
 */
export function chunkText(input: string, size = 420, overlap = 64): string[] {
  const text = input
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      const part = text.slice(start, end);
      const boundary = Math.max(
        part.lastIndexOf('\n\n'),
        part.lastIndexOf('. '),
        part.lastIndexOf('\n'),
      );
      if (boundary > size / 2) end = start + boundary + 1;
    }
    const chunk = text.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end === text.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}
