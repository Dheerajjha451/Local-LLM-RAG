import { z } from 'zod';

export const jobSchema = z
  .object({
    id: z.string().uuid(),
    document_id: z.string().uuid(),
    workspace_id: z.string().uuid(),
    owner_id: z.string().uuid(),
    version: z.number().int().positive(),
    filename: z.string().min(1).max(1000),
    content_hash: z.string().regex(/^[0-9a-f]{64}$/),
    content_type: z.string().max(200),
    object_path: z.string().min(1),
    lease_token: z.string().uuid(),
  })
  .refine(
    (job) => job.object_path.startsWith(`${job.workspace_id}/${job.owner_id}/`),
    'Invalid staged file path',
  );
