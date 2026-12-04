import { z } from 'zod';

export const sourceSchema = z.object({
  id: z.string().uuid(),
  document_id: z.string().uuid(),
  name: z.string().min(1),
  content: z.string().min(1),
  version: z.number().int().positive(),
  updated_at: z.string().datetime({ offset: true }),
  similarity: z.number().finite(),
});

export const sourcesSchema = z.array(sourceSchema);
