import type { Source } from '@/types';
import { scoreNliPairs, type NliPair } from './citation-verification';

export type ConflictReport = {
  status: 'possible-conflict' | 'no-conflict-detected' | 'unavailable' | 'not-enough-sources';
  pairs: { first: number; second: number; firstText: string; secondText: string }[];
  truncated: boolean;
};

/** This limited model comparison finds possible disagreements; it cannot prove sources agree. */
export async function detectConflicts(
  sources: Source[],
  signal?: AbortSignal,
  scorer: (pairs: NliPair[]) => Promise<number[][]> = scoreNliPairs,
): Promise<ConflictReport> {
  if (sources.length < 2) return { status: 'not-enough-sources', pairs: [], truncated: false };
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  const sentences = sources.map((source) =>
    [...segmenter.segment(source.content)]
      .map((part) => part.segment.trim())
      .filter((text) => text.length >= 15 && text.length <= 500)
      .slice(0, 3),
  );
  const candidates: { first: number; second: number; firstText: string; secondText: string }[] = [];
  for (let i = 0; i < sources.length; i++)
    for (let j = i + 1; j < sources.length; j++) {
      if (sources[i].id === sources[j].id) continue;
      for (const firstText of sentences[i])
        for (const secondText of sentences[j]) {
          if (firstText.toLowerCase() !== secondText.toLowerCase())
            candidates.push({ first: i + 1, second: j + 1, firstText, secondText });
        }
    }
  if (!candidates.length) return { status: 'unavailable', pairs: [], truncated: false };
  const selected = candidates.slice(0, 20);
  const inputs = selected.flatMap((pair) => [
    { premise: pair.firstText, hypothesis: pair.secondText },
    { premise: pair.secondText, hypothesis: pair.firstText },
  ]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (signal?.aborted) throw new Error('Request cancelled.');
    const scores = await Promise.race([
      scorer(inputs),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Conflict check timed out.')), 12000);
      }),
    ]);
    if (signal?.aborted) throw new Error('Request cancelled.');
    if (
      scores.length !== inputs.length ||
      scores.some((row) => row.length !== 3 || row.some((value) => !Number.isFinite(value)))
    )
      throw new Error('Invalid conflict model scores.');
    const pairs = selected
      .filter((_, index) => scores[index * 2][0] >= 0.9 && scores[index * 2 + 1][0] >= 0.9)
      .slice(0, 3);
    return {
      status: pairs.length ? 'possible-conflict' : 'no-conflict-detected',
      pairs,
      truncated: candidates.length > selected.length,
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: 'unavailable', pairs: [], truncated: candidates.length > selected.length };
  } finally {
    clearTimeout(timer);
  }
}

/** Only give the generator hints that overlap the question and both passages.
 * This conservative filter reduces irrelevant comparisons; it can miss real conflicts. */
export function relevantConflictPairs(
  question: string,
  pairs: ConflictReport['pairs'],
): ConflictReport['pairs'] {
  const stop = new Set([
    'what',
    'which',
    'when',
    'where',
    'does',
    'have',
    'about',
    'tell',
    'there',
    'their',
    'from',
    'this',
    'that',
    'with',
    'many',
    'much',
    'more',
    'they',
    'them',
    'would',
    'could',
    'should',
  ]);
  const terms = [
    ...new Set(
      (question.toLowerCase().match(/[a-z0-9]{4,}/g) || []).filter((term) => !stop.has(term)),
    ),
  ];
  return pairs.filter((pair) => {
    const first = pair.firstText.toLowerCase();
    const second = pair.secondText.toLowerCase();
    return terms.some((term) => first.includes(term) && second.includes(term));
  });
}
