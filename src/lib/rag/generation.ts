export type GenerationMessage = { role: 'system' | 'user' | 'assistant'; content: string };
type ModelChunk = { message: { content: string }; done?: boolean; done_reason?: string };

/** Detect only clear formatting truncation; complete prose without punctuation is allowed. */
export function looksVisiblyIncomplete(text: string): boolean {
  const lastLine = text.trimEnd().split('\n').at(-1) || '';
  const boldMarkers = (text.match(/(?<!\\)\*\*/g) || []).length;
  const openParentheses = (lastLine.match(/\(/g) || []).length;
  const closeParentheses = (lastLine.match(/\)/g) || []).length;
  return boldMarkers % 2 !== 0 || (lastLine.length < 500 && openParentheses > closeParentheses);
}

/** Resume once after a reported limit or clearly incomplete formatting. */
export async function* continueTruncatedGeneration(
  initial: GenerationMessage[],
  generate: (messages: GenerationMessage[]) => Promise<AsyncIterable<ModelChunk>>,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  let messages = initial;
  let total = '';
  for (let segment = 0; segment < 2; segment++) {
    if (signal?.aborted) throw new Error('Response stopped.');
    let reason: string | undefined;
    let finished = false;
    let partText = '';
    for await (const part of await generate(messages)) {
      if (signal?.aborted) throw new Error('Response stopped.');
      if (part.message.content) {
        partText += part.message.content;
        total += part.message.content;
        yield part.message.content;
      }
      if (part.done) {
        finished = true;
        reason = part.done_reason;
      }
    }
    if (!finished) throw new Error('The response was interrupted. Please try again.');
    if (!partText.trim()) throw new Error('The local model returned an empty response.');
    if (reason !== 'length' && !looksVisiblyIncomplete(total)) return;
    if (segment === 1)
      throw new Error(
        'The response reached the model limit. Please ask for a shorter answer or one section at a time.',
      );
    messages = [
      ...initial,
      { role: 'assistant', content: total },
      {
        role: 'user',
        content:
          'Continue exactly where you stopped. Do not repeat or summarize anything already written.',
      },
    ];
  }
}
