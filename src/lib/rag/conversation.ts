import { z } from 'zod';

export const chatRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  question: z.string().trim().min(1).max(2000),
  previousQuestions: z.array(z.string().trim().min(1).max(2000)).max(4).default([]),
  previousAnswer: z.string().max(1500).optional(),
});

/** Query rewriting must not add a long response or an empty query to retrieval. */
export function normalizeRewrittenQuestion(output: string, original: string): string {
  const candidate = output
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .trim();
  if (!candidate || candidate.length > 500 || /[\r\n]/.test(candidate)) return original;
  return candidate;
}
