import type { Document } from './document';
import type { QuestionTopic } from '../lib/rag/topic';

export type WorkspaceInfo = { id: string; name: string; role: 'admin' | 'member' };
export type DocumentsResponse = { documents: Document[]; userId: string; email: string | null };
export type WorkspaceMember = {
  user_id: string;
  email: string | null;
  role: 'admin' | 'member';
  joined_at: string;
};
export type WorkspaceAnalyticsData = {
  langsmithConfigured: boolean;
  questions: {
    topic: QuestionTopic;
    outcome: 'retrieved' | 'no_evidence' | 'conversational';
    total: number;
  }[];
  documents: { topic: QuestionTopic; total: number }[];
};
