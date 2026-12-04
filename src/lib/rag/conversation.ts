/** Remove control and bidirectional formatting characters without deleting ordinary language. */
export function sanitizePromptText(text: string): string {
  return text
    .normalize('NFC')
    .replace(
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g,
      '',
    )
    .trim();
}

/** Query rewriting must not add a long response or an empty query to retrieval. */
export function normalizeRewrittenQuestion(output: string, original: string): string {
  const candidate = output
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .trim();
  if (!candidate || candidate.length > 500 || /[\r\n]/.test(candidate)) return original;
  return candidate;
}
