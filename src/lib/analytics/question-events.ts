import type { SupabaseClient } from '@supabase/supabase-js';
import { classifyQuestion } from '../rag/topic';

/** Aggregate retrieval outcomes only; question and answer text are never stored here. */
export async function recordQuestionEvent(
  db: SupabaseClient,
  workspaceId: string,
  question: string,
  outcome: 'retrieved' | 'no_evidence' | 'conversational',
) {
  try {
    const { error } = await db.rpc('record_question_event', {
      target_workspace: workspaceId,
      question_topic: classifyQuestion(question),
      retrieval_outcome: outcome,
    });
    if (error) console.warn('Question analytics could not be recorded.');
  } catch {
    console.warn('Question analytics could not be recorded.');
  }
}
