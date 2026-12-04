import { z } from 'zod';

export const workspaceIdSchema = z.string().uuid();

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export const workspaceMemberSchema = z.object({
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
});

export const workspaceInvitationSchema = z.object({
  workspaceId: z.string().uuid(),
  email: z.string().trim().email().max(320),
});

export const acceptInvitationSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
