import type { Source } from '@/types';

/** Stable ordering by cross-encoder relevance; scores are not probabilities. */
export function orderByRerankerScores(sources: Source[], scores: number[], limit = 5): Source[] {
  if (scores.length !== sources.length || scores.some((score) => !Number.isFinite(score)))
    throw new Error('Reranker returned invalid scores.');
  return sources
    .map((source, index) => ({ source, index, score: scores[index] }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((item) => item.source);
}

// Share model loading across requests; clear failed loads so a later request can retry.
let modelPromise:
  | Promise<{
      tokenizer: Awaited<
        ReturnType<typeof import('@huggingface/transformers').AutoTokenizer.from_pretrained>
      >;
      model: Awaited<
        ReturnType<
          typeof import('@huggingface/transformers').AutoModelForSequenceClassification.from_pretrained
        >
      >;
    }>
  | undefined;

async function getReranker() {
  if (!modelPromise) {
    modelPromise = (async () => {
      const { AutoTokenizer, AutoModelForSequenceClassification } =
        await import('@huggingface/transformers');
      const modelId = process.env.RERANK_MODEL || 'Xenova/ms-marco-MiniLM-L-6-v2';
      const [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(modelId),
        AutoModelForSequenceClassification.from_pretrained(modelId, { dtype: 'q8' }),
      ]);
      return { tokenizer, model };
    })().catch((error) => {
      modelPromise = undefined;
      throw error;
    });
  }
  return modelPromise;
}

/** Local, optional cross-encoder. Falls back to RRF ordering if unavailable. */
export async function rerankSources(
  question: string,
  sources: Source[],
  signal?: AbortSignal,
): Promise<{ sources: Source[]; status: 'applied' | 'disabled' | 'fallback' | 'not-needed' }> {
  if (process.env.RERANK_ENABLED === 'false')
    return { sources: sources.slice(0, 5), status: 'disabled' };
  if (sources.length < 2) return { sources: sources.slice(0, 5), status: 'not-needed' };
  try {
    if (signal?.aborted) throw new Error('Request cancelled.');
    let timeout: ReturnType<typeof setTimeout> | undefined;
    // A slow download falls back to RRF for this request; the shared load may still complete.
    const loadTimeout = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Reranker load timed out.')), 20000);
    });
    const { tokenizer, model } = await Promise.race([getReranker(), loadTimeout]).finally(() =>
      clearTimeout(timeout),
    );
    if (signal?.aborted) throw new Error('Request cancelled.');
    const features = tokenizer(
      sources.map(() => question),
      {
        text_pair: sources.map((source) => source.content),
        padding: true,
        truncation: true,
        max_length: 256,
      },
    );
    const result = await model(features);
    if (signal?.aborted) throw new Error('Request cancelled.');
    return {
      sources: orderByRerankerScores(sources, Array.from(result.logits.data, Number)),
      status: 'applied',
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn('Local reranker unavailable; using reciprocal-rank fusion ordering.');
    return { sources: sources.slice(0, 5), status: 'fallback' };
  }
}
