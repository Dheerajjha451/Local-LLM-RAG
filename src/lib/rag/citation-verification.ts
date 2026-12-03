import type { Source } from '@/types';

export type ClaimCheck = {
  claim: string;
  citations: number[];
  status: 'appears-supported' | 'needs-review' | 'uncited' | 'invalid-citation' | 'not-checked';
};
export type CitationReport = {
  status: 'complete' | 'partial' | 'unavailable' | 'disabled';
  claims: ClaimCheck[];
  truncated: boolean;
};
type Pair = { premise: string; hypothesis: string; claimIndex: number };

/** Split prose conservatively; extraction and NLI are heuristic, not formal verification. */
export function extractCitationClaims(answer: string, sourceCount: number): ClaimCheck[] {
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  // Markdown list markers are layout, not factual claims. Split by line first so
  // Intl.Segmenter does not mistake an ordered-list number for a sentence.
  const lines = answer
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^(?:[-+*]\s+|\d+[.)]\s+)/, '')
        .replace(/^#{1,6}\s+/, '')
        .replace(/\*\*|__/g, '')
        .trim(),
    )
    .filter(
      (line) => line && !/^\d+[.)]?$/.test(line) && !(line.endsWith(':') && line.length < 160),
    );
  const segments = lines
    .flatMap((line) => [...segmenter.segment(line)].map((part) => part.segment.trim()))
    .filter(Boolean);
  const combined: string[] = [];
  for (let segment of segments) {
    const prefix = segment.match(/^(?:\[\d+\]\s*)+/)?.[0];
    if (prefix && combined.length) {
      combined[combined.length - 1] += ` ${prefix.trim()}`;
      segment = segment.slice(prefix.length).trim();
    }
    if (segment) combined.push(segment);
  }
  return combined.map((claim) => {
    const citations = [
      ...new Set([...claim.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]))),
    ];
    const status = !citations.length
      ? 'uncited'
      : citations.some((n) => n < 1 || n > sourceCount)
        ? 'invalid-citation'
        : 'not-checked';
    return { claim, citations, status };
  });
}

type Classifier = {
  tokenizer: Awaited<
    ReturnType<typeof import('@huggingface/transformers').AutoTokenizer.from_pretrained>
  >;
  model: Awaited<
    ReturnType<
      typeof import('@huggingface/transformers').AutoModelForSequenceClassification.from_pretrained
    >
  >;
};
let classifierPromise: Promise<Classifier> | undefined;
async function classifier() {
  if (!classifierPromise)
    classifierPromise = (async () => {
      const { AutoTokenizer, AutoModelForSequenceClassification } =
        await import('@huggingface/transformers');
      const id = process.env.CITATION_VERIFICATION_MODEL || 'Xenova/nli-deberta-v3-xsmall';
      const [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(id),
        AutoModelForSequenceClassification.from_pretrained(id, { dtype: 'q8' }),
      ]);
      const labels = (model.config as unknown as { id2label?: Record<string, string> }).id2label;
      if (
        labels?.['0']?.toLowerCase() !== 'contradiction' ||
        labels?.['1']?.toLowerCase() !== 'entailment' ||
        labels?.['2']?.toLowerCase() !== 'neutral'
      )
        throw new Error('Unsupported citation verification model labels.');
      return { tokenizer, model };
    })().catch((error) => {
      classifierPromise = undefined;
      throw error;
    });
  return classifierPromise;
}

export type NliPair = { premise: string; hypothesis: string };
/** Shared local model; output order is contradiction, entailment, neutral. */
export async function scoreNliPairs(pairs: NliPair[]): Promise<number[][]> {
  const { tokenizer, model } = await classifier();
  const features = tokenizer(
    pairs.map((pair) => pair.premise),
    {
      text_pair: pairs.map((pair) => pair.hypothesis),
      padding: true,
      truncation: true,
      max_length: 256,
    },
  );
  const logits = Array.from((await model(features)).logits.data, Number);
  if (logits.length !== pairs.length * 3 || logits.some((value) => !Number.isFinite(value)))
    throw new Error('Invalid NLI model output.');
  return pairs.map((_, i) => {
    const values = logits.slice(i * 3, i * 3 + 3);
    const peak = Math.max(...values);
    const probabilities = values.map((value) => Math.exp(value - peak));
    const total = probabilities.reduce((a, b) => a + b, 0);
    return probabilities.map((value) => value / total);
  });
}

async function scorePairs(pairs: Pair[]): Promise<number[]> {
  return (await scoreNliPairs(pairs)).map((scores) => scores[1]);
}

/** A bounded sentence/source NLI check. The result is a warning aid, not a truth guarantee. */
export async function verifyCitations(
  answer: string,
  sources: Source[],
  signal?: AbortSignal,
  scorer = scorePairs,
): Promise<CitationReport> {
  const all = extractCitationClaims(answer, sources.length);
  const claims = all.slice(0, 20);
  const truncated = all.length > claims.length;
  if (process.env.CITATION_VERIFICATION_ENABLED === 'false')
    return { status: 'disabled', claims, truncated };
  const pairs: Pair[] = [];
  for (const [claimIndex, claim] of claims.entries()) {
    if (
      claim.status !== 'not-checked' ||
      claim.claim.length > 1000 ||
      pairs.length + claim.citations.length > 40
    )
      continue;
    for (const citation of claim.citations)
      pairs.push({
        claimIndex,
        premise: sources[citation - 1].content,
        hypothesis: claim.claim.replace(/\[\d+\]/g, '').trim(),
      });
  }
  if (!pairs.length) return { status: truncated ? 'partial' : 'complete', claims, truncated };
  try {
    if (signal?.aborted) throw new Error('Request cancelled.');
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Citation check timed out.')), 20000);
    });
    const scores = await Promise.race([scorer(pairs), deadline]).finally(() =>
      clearTimeout(timeout),
    );
    if (signal?.aborted) throw new Error('Request cancelled.');
    if (scores.length !== pairs.length || scores.some((score) => !Number.isFinite(score)))
      throw new Error('Invalid citation scores.');
    for (const [index, claim] of claims.entries()) {
      const pairIndexes = pairs.flatMap((pair, i) => (pair.claimIndex === index ? [i] : []));
      if (pairIndexes.length === claim.citations.length && pairIndexes.length)
        claim.status = pairIndexes.every((i) => scores[i] >= 0.8)
          ? 'appears-supported'
          : 'needs-review';
    }
    return {
      status:
        truncated || claims.some((claim) => claim.status === 'not-checked')
          ? 'partial'
          : 'complete',
      claims,
      truncated,
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn('Local citation assessment unavailable.');
    return { status: 'unavailable', claims, truncated };
  }
}
