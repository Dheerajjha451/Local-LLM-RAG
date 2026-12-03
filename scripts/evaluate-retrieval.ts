import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { retrievalMetrics } from '../src/lib/rag/evaluation';

const rowSchema = z.object({
  id: z.string().min(1),
  relevant: z.array(z.string().min(1)),
  retrieved: z.array(z.string().min(1)),
});
const datasetSchema = z.array(rowSchema).min(1);

async function main() {
  const [path, cutoff = '5'] = process.argv.slice(2);
  if (!path) throw new Error('Usage: npm run evaluate:retrieval -- <results.json> [k]');
  const k = Number(cutoff);
  const rows = datasetSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  const results = rows.map((row) => ({
    id: row.id,
    ...retrievalMetrics(row.retrieved, row.relevant, k),
  }));
  const average = (values: (number | null)[]) => {
    const valid = values.filter((v): v is number => v !== null);
    return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  };
  const summary = {
    count: rows.length,
    k,
    precisionAtK: average(results.map((r) => r.precisionAtK)),
    recallAtK: average(results.map((r) => r.recallAtK)),
    mrr: average(results.map((r) => r.reciprocalRank)),
    ndcgAtK: average(results.map((r) => r.ndcgAtK)),
    hitRateAtK: average(results.map((r) => r.hitRateAtK)),
    unanswerableCount: rows.filter((row) => row.relevant.length === 0).length,
  };
  process.stdout.write(JSON.stringify({ summary, results }, null, 2) + '\n');
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Evaluation failed.');
  process.exitCode = 1;
});
