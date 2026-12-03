import type { Source } from '@/types';

/** Reciprocal rank fusion combines ordered retrieval lists without mixing incompatible score scales. */
export function fuseSources(lists: Source[][], limit = 5, rankConstant = 60): Source[] {
  const candidates = new Map<string, { source: Source; score: number; first: number }>();
  let order = 0;
  for (const list of lists) {
    const seen = new Set<string>();
    list.forEach((source, index) => {
      if (seen.has(source.id)) return;
      seen.add(source.id);
      const existing = candidates.get(source.id);
      if (existing) existing.score += 1 / (rankConstant + index + 1);
      else
        candidates.set(source.id, {
          source,
          score: 1 / (rankConstant + index + 1),
          first: order++,
        });
    });
  }
  return [...candidates.values()]
    .sort((a, b) => b.score - a.score || a.first - b.first)
    .slice(0, limit)
    .map(({ source }) => source);
}

/** Remove duplicate text only within the same document version; keep distinct sources and claims. */
export function deduplicateSources(sources: Source[]): Source[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    const text = source.content.replace(/\s+/g, ' ').trim();
    const key = JSON.stringify([source.document_id, source.version, text]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
