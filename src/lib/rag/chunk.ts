/** Small chunks fit all-minilm's context; the default overlap is 15% of each passage. */
export function chunkText(input: string, size = 420, overlap?: number): string[] {
  if (
    !Number.isInteger(size) ||
    size < 2 ||
    (overlap !== undefined && (!Number.isInteger(overlap) || overlap < 0 || overlap >= size))
  ) {
    throw new RangeError(
      'Chunk size must be at least 2 and overlap must be smaller than the chunk size.',
    );
  }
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
      // Avoid splitting a UTF-16 surrogate pair across chunks or database rows.
      if (/[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end])) end--;
    }
    const chunk = text.slice(start, end);
    if (chunk.trim()) chunks.push(chunk);
    if (end === text.length) break;
    const overlapLength = overlap ?? Math.round((end - start) * 0.15);
    let next = Math.max(start + 1, end - overlapLength);
    if (/[\uDC00-\uDFFF]/.test(text[next]) && /[\uD800-\uDBFF]/.test(text[next - 1])) next++;
    start = Math.min(next, end);
  }
  return chunks;
}
