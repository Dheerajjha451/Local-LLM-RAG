import { z } from 'zod';

export const retrievalEvaluationRowSchema = z.object({
  id: z.string().min(1),
  relevant: z.array(z.string().min(1)),
  retrieved: z.array(z.string().min(1)),
});

export const retrievalEvaluationDatasetSchema = z.array(retrievalEvaluationRowSchema).min(1);
