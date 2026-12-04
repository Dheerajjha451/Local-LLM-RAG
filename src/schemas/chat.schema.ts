import { z } from 'zod';
import { sanitizePromptText } from '../lib/rag/conversation';

export const chatRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  question: z.string().max(2000).transform(sanitizePromptText).pipe(z.string().min(1)),
  previousQuestions: z
    .array(z.string().max(2000).transform(sanitizePromptText).pipe(z.string().min(1)))
    .max(4)
    .default([]),
  previousAnswer: z.string().max(1500).transform(sanitizePromptText).optional(),
});
