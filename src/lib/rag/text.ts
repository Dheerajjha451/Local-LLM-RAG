/** PostgreSQL text cannot contain U+0000; preserve all other characters. */
export function sanitizeText(text: string): string {
  return text.replace(/\u0000/g, '');
}

/** Decode UTF-8 and BOM-marked UTF-16 text files before normalization. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  return new TextDecoder('utf-8').decode(bytes);
}
