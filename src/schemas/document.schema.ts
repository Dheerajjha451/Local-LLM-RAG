import { z } from 'zod';

export const documentAccessSchema = z.object({
  userId: z.string().uuid(),
  workspaceId: z.string().uuid(),
});
