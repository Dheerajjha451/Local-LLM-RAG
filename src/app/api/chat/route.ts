import { requireWorkspace } from '@/lib/supabase/workspace';
import { serverClient } from '@/lib/supabase/server';
import { embed, streamAnswer, resolveQuestion } from '@/lib/rag/models';
import { chatRequestSchema } from '@/lib/rag/conversation';
import { errorResponse } from '@/lib/errors';
import { verifyCitations } from '@/lib/rag/citation-verification';
import { revalidateEvidence } from '@/lib/rag/evidence';
import { rerankSources } from '@/lib/rag/rerank';
import { fuseSources } from '@/lib/rag/rank';
import { chatStreamResponse } from '@/lib/rag/chat-stream-response';
import type { Source } from '@/types';
import { conversationalReply } from '@/lib/rag/intent';

export async function POST(request: Request) {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const parsed = chatRequestSchema.safeParse(await request.json());
    if (!parsed.success)
      return errorResponse(
        new Error('Please provide a valid question and conversation history.'),
        400,
      );
    const { question, previousQuestions, previousAnswer } = parsed.data;
    const workspaceId = await requireWorkspace(db, user.id, parsed.data.workspaceId);
    const reply = conversationalReply(question);
    if (reply)
      return chatStreamResponse(
        [],
        async function* () {
          yield reply;
        },
        request.signal,
      );

    const resolved = await resolveQuestion(question, previousQuestions, previousAnswer);
    async function search(query: string): Promise<Source[][]> {
      const vector = await embed(query);
      const queryEmbedding = JSON.stringify(vector);
      const [semantic, bm25] = await Promise.all([
        db.rpc('match_chunks', {
          query_embedding: queryEmbedding,
          target_workspace: workspaceId,
          match_count: 10,
          min_similarity: 0.2,
        }),
        db.rpc('search_chunks_lexical', {
          query_embedding: queryEmbedding,
          target_workspace: workspaceId,
          search_text: query,
          match_count: 10,
        }),
      ]);
      if (semantic.error) throw semantic.error;
      if (bm25.error) throw bm25.error;
      return [semantic.data || [], bm25.data || []];
    }
    // Rewritten and original queries can retrieve different evidence; fuse their rankings.
    const searches = await Promise.all([
      search(resolved),
      ...(resolved !== question ? [search(question)] : []),
    ]);
    let sources = fuseSources(searches.flat(), 10);
    // If a short pronoun-based follow-up has no matches, the preceding question
    // can recover the same sources. It is only a search hint, never evidence.
    if (
      !sources.length &&
      /\b(he|him|his|she|her|they|them|their|it|its)\b/i.test(question) &&
      previousQuestions.length
    ) {
      sources = fuseSources(await search(previousQuestions[previousQuestions.length - 1]), 10);
    }
    if (!sources.length)
      return chatStreamResponse(
        [],
        async function* () {
          yield 'I couldn’t find a relevant passage in the documents you can access. Try naming the person or document, or rephrasing your question.';
        },
        request.signal,
      );
    // Re-read evidence under RLS before either model sees it. A later revocation still cannot
    // retract text already sent to a model, so this does not eliminate every timing window.
    await revalidateEvidence(db, sources, workspaceId);
    const reranked = await rerankSources(resolved, sources, request.signal);
    sources = reranked.sources;
    await revalidateEvidence(db, sources, workspaceId);
    const context = sources
      .map(
        (source: Source, index: number) =>
          `[${index + 1}] ${source.name} · version ${source.version} · indexed ${source.updated_at}\n${source.content}`,
      )
      .join('\n\n');
    return chatStreamResponse(
      sources,
      (signal) => streamAnswer(resolved, context, signal),
      request.signal,
      reranked.status,
      async (answer, signal) => {
        await revalidateEvidence(db, sources, workspaceId);
        return verifyCitations(answer, sources, signal);
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
