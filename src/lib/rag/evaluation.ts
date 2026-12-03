/** Metrics for a single query with binary relevance. Duplicate retrieved IDs count once. */
export function retrievalMetrics(retrieved: string[], relevant: string[], k: number) {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer.');
  const results = retrieved.slice(0, k);
  const gold = new Set(relevant);
  const seen = new Set<string>();
  const hits = results.map((id) => {
    const hit = gold.has(id) && !seen.has(id);
    seen.add(id);
    return hit;
  });
  const hitCount = hits.filter(Boolean).length;
  const firstHit = hits.indexOf(true);
  const dcg = hits.reduce((sum, hit, index) => sum + (hit ? 1 / Math.log2(index + 2) : 0), 0);
  const idealCount = Math.min(gold.size, k);
  const ideal = Array.from({ length: idealCount }, (_, index) => 1 / Math.log2(index + 2)).reduce(
    (a, b) => a + b,
    0,
  );
  return {
    precisionAtK: hitCount / k,
    recallAtK: gold.size ? hitCount / gold.size : null,
    reciprocalRank: gold.size ? (firstHit < 0 ? 0 : 1 / (firstHit + 1)) : null,
    ndcgAtK: ideal ? dcg / ideal : null,
    hitRateAtK: gold.size ? (firstHit < 0 ? 0 : 1) : null,
  };
}
