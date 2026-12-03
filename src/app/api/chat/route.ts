import { serverClient } from '@/lib/supabase/server';
import { embed, streamAnswer, resolveQuestion } from '@/lib/rag/models';
import { chatRequestSchema } from '@/lib/rag/conversation';
import { errorResponse } from '@/lib/errors';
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
    async function search(query: string) {
      const vector = await embed(query);
      const { data, error } = await db.rpc('match_chunks', {
        query_embedding: JSON.stringify(vector),
        match_count: 5,
        min_similarity: 0.2,
      });
      if (error) throw error;
      return data || [];
    }
    const searches = await Promise.all([
      search(resolved),
      ...(resolved !== question ? [search(question)] : []),
    ]);
    const uniqueSources = new Map<string, Source>();
    for (const source of searches.flat()) {
      const existing = uniqueSources.get(source.id);
      if (!existing || source.similarity > existing.similarity)
        uniqueSources.set(source.id, source);
    }
    let sources = [...uniqueSources.values()]
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 5);
    // If a short pronoun-based follow-up has no matches, the preceding question
    // can recover the same sources. It is only a search hint, never evidence.
    if (
      !sources.length &&
      /\b(he|him|his|she|her|they|them|their|it|its)\b/i.test(question) &&
      previousQuestions.length
    ) {
      sources = await search(previousQuestions[previousQuestions.length - 1]);
    }
    if (!sources.length)
      return chatStreamResponse(
        [],
        async function* () {
          yield 'I couldn’t find a relevant passage in the documents you can access. Try naming the person or document, or rephrasing your question.';
        },
        request.signal,
      );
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
    );
  } catch (error) {
    return errorResponse(error);
  }
}
