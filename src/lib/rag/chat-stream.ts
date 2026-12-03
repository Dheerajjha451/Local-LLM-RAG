import type { Source } from '@/types';
import type { CitationReport } from './citation-verification';

export type ChatStreamEvent =
  | {
      type: 'sources';
      sources: Source[];
      ranking?: 'applied' | 'disabled' | 'fallback' | 'not-needed';
    }
  | { type: 'delta'; text: string }
  | { type: 'citation-checking' }
  | { type: 'citation-check'; report: CitationReport }
  | { type: 'error'; message: string }
  | { type: 'done' };

/** Parse newline-delimited JSON across arbitrary UTF-8 and network chunk boundaries. */
export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatStreamEvent) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let done = false;
  function consume(line: string) {
    if (!line.trim()) return;
    const event = JSON.parse(line) as ChatStreamEvent;
    if (done) throw new Error('Received data after the response completed.');
    if (event.type === 'error') throw new Error(event.message || 'The response was interrupted.');
    if (event.type === 'done') done = true;
    else if (
      event.type !== 'sources' &&
      event.type !== 'delta' &&
      event.type !== 'citation-checking' &&
      event.type !== 'citation-check'
    )
      throw new Error('Invalid response from the server.');
    onEvent(event);
  }
  try {
    while (true) {
      const part = await reader.read();
      buffer += decoder.decode(part.value, { stream: !part.done });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) consume(line);
      if (part.done) break;
    }
    if (buffer.trim()) consume(buffer);
    if (!done) throw new Error('The response was interrupted. Please try again.');
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
