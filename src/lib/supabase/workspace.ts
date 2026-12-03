import { z } from 'zod';
import { AppError } from '@/lib/errors';
import type { serverClient } from './server';

export const workspaceIdSchema = z.string().uuid();

/** Scope comes from the request, but membership is always verified using the caller's JWT. */
export async function requireWorkspace(
  db: Awaited<ReturnType<typeof serverClient>>,
  userId: string,
  value: unknown,
): Promise<string> {
  const parsed = workspaceIdSchema.safeParse(value);
  if (!parsed.success) throw new AppError('Select a valid workspace.', 400);
  const { data, error } = await db
    .from('workspace_members')
    .select('workspace_id')
    .eq('workspace_id', parsed.data)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new AppError('Could not verify workspace access.', 503);
  if (!data) throw new AppError('Workspace access denied.', 403);
  return parsed.data;
}
