'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Send, LoaderCircle, RotateCcw } from 'lucide-react';
import { Streamdown } from 'streamdown';
import type { ChatResponse } from '@/types';
import type { CitationReport } from '@/lib/rag/citation-verification';
import { formatDocumentDateTime } from '@/helpers/format-document-date';
import { readChatStream } from '@/lib/rag/chat-stream';
import { citationWarning } from '@/lib/rag/citations';

type Turn = {
  id: string;
  question: string;
  response?: ChatResponse;
  error?: string;
  complete?: boolean;
  ranking?: 'applied' | 'disabled' | 'fallback' | 'not-needed';
  checkingCitations?: boolean;
  citationReport?: CitationReport;
};

export function AssistantChat({
  signedIn,
  workspaceId,
}: {
  signedIn: boolean;
  workspaceId: string;
}) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState(false);
  const [headerTarget, setHeaderTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHeaderTarget(document.getElementById('chat-navigation-header'));
  }, []);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  const conversationRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  useEffect(() => {
    const container = conversationRef.current;
    if (container && followLatest.current) container.scrollTop = container.scrollHeight;
  }, [turns]);
  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (signedIn && !pending && question.trim()) event.currentTarget.form?.requestSubmit();
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending) return;
    const id = crypto.randomUUID();
    followLatest.current = true;
    setTurns((previous) => [...previous, { id, question: text }]);
    setQuestion('');
    setPending(true);
    try {
      const previousQuestions = turns
        .filter((turn) => turn.response && turn.complete)
        .slice(-4)
        .map((turn) => turn.question);
      const previousSourcedTurn = [...turns]
        .reverse()
        .find((turn) => turn.complete && turn.response?.sources.length);
      const previousAnswer = previousSourcedTurn?.response?.answer.slice(0, 1500);
      const controller = new AbortController();
      requestRef.current = controller;
      const response = await fetch('/api/chat', {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, previousQuestions, previousAnswer, workspaceId }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'Could not get an answer.');
      }
      if (!response.body) throw new Error('Streaming is unavailable in this browser.');
      await readChatStream(response.body, (event) => {
        setTurns((previous) =>
          previous.map((turn) => {
            if (turn.id !== id) return turn;
            const current = turn.response || { answer: '', sources: [] };
            if (event.type === 'sources')
              return {
                ...turn,
                ranking: event.ranking,
                response: { ...current, sources: event.sources },
              };
            if (event.type === 'delta')
              return { ...turn, response: { ...current, answer: current.answer + event.text } };
            if (event.type === 'citation-checking') return { ...turn, checkingCitations: true };
            if (event.type === 'citation-check')
              return { ...turn, checkingCitations: false, citationReport: event.report };
            if (event.type === 'done') return { ...turn, complete: true };
            return turn;
          }),
        );
      });
    } catch (error) {
      setTurns((previous) =>
        previous.map((turn) =>
          turn.id === id
            ? {
                ...turn,
                error: error instanceof Error ? error.message : 'Could not get an answer.',
              }
            : turn,
        ),
      );
    } finally {
      requestRef.current = null;
      setPending(false);
    }
  }
  return (
    <section className="assistant-chat">
      {headerTarget &&
        createPortal(
          <>
            <div className="chat-nav-title">
              <h1>Ask your documents</h1>
              <p>Answers are based on documents you can access.</p>
            </div>
            <button
              className="icon-button"
              title="Clear conversation"
              aria-label="Clear conversation"
              disabled={pending || !turns.length}
              onClick={() => setTurns([])}
            >
              <RotateCcw size={18} />
            </button>
          </>,
          headerTarget,
        )}
      <div
        ref={conversationRef}
        className="assistant-conversation"
        role="log"
        aria-label="Conversation"
        aria-live="polite"
        tabIndex={0}
        onScroll={(event) => {
          const element = event.currentTarget;
          followLatest.current =
            element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
      >
        {turns.length === 0 && (
          <div className="assistant-empty">
            <div className="assistant-avatar">
              <Bot size={25} />
            </div>
            <h2>What would you like to know?</h2>
            <p>Ask a question about your documents. Sources appear with each answer.</p>
          </div>
        )}
        {turns.map((turn) => (
          <div className="assistant-turn" key={turn.id}>
            <div className="user-message">{turn.question}</div>
            <div className="assistant-message">
              <div className="assistant-avatar">
                <Bot size={18} />
              </div>
              <div className="assistant-message-body">
                {turn.response ? (
                  <>
                    {turn.response.answer ? (
                      <div className="markdown">
                        <Streamdown mode={turn.complete ? 'static' : 'streaming'}>
                          {turn.response.answer}
                        </Streamdown>
                      </div>
                    ) : !turn.error ? (
                      <p>
                        <LoaderCircle size={16} className="spin" /> Generating answer…
                      </p>
                    ) : null}
                    {turn.error && (
                      <p className="error" role="alert">
                        {turn.error}
                      </p>
                    )}
                    {!turn.complete &&
                      !turn.checkingCitations &&
                      turn.response.answer &&
                      turn.response.sources.length > 0 && (
                        <p role="status">
                          Draft answer · citation assessment runs after generation.
                        </p>
                      )}
                    {turn.checkingCitations && <p role="status">Checking cited passages…</p>}
                    {turn.citationReport && (
                      <details className="citation-check-report">
                        <summary>
                          Citation assessment ·{' '}
                          {turn.citationReport.status === 'unavailable'
                            ? 'unavailable'
                            : turn.citationReport.status === 'disabled'
                              ? 'disabled'
                              : `${turn.citationReport.claims.length} sentences listed`}
                        </summary>
                        <p>
                          This automated sentence-level assessment can be wrong and does not prove
                          an answer is correct. Review the original sources.
                        </p>
                        {turn.citationReport.claims.map((claim, index) => (
                          <p key={index}>
                            <b>
                              {claim.status === 'appears-supported'
                                ? 'Appears supported'
                                : claim.status === 'uncited'
                                  ? 'No citation'
                                  : claim.status === 'invalid-citation'
                                    ? 'Invalid citation'
                                    : claim.status === 'not-checked'
                                      ? 'Not checked'
                                      : 'Needs review'}
                              :
                            </b>{' '}
                            {claim.claim}
                          </p>
                        ))}
                        {turn.citationReport.truncated && (
                          <p>Some sentences exceeded the checking limit and were not assessed.</p>
                        )}
                      </details>
                    )}
                    {turn.ranking === 'fallback' && (
                      <p className="citation-warning" role="status">
                        Local reranking was unavailable. Results use hybrid rank fusion.
                      </p>
                    )}
                    {turn.complete &&
                      citationWarning(turn.response.answer, turn.response.sources.length) && (
                        <p className="citation-warning" role="status">
                          {citationWarning(turn.response.answer, turn.response.sources.length)}
                        </p>
                      )}
                    {turn.response.sources.length > 0 && (
                      <details className="assistant-sources">
                        <summary>
                          {turn.response.sources.length} retrieved passage
                          {turn.response.sources.length === 1 ? '' : 's'}
                        </summary>
                        {turn.response.sources.map((source, index) => (
                          <article key={source.id}>
                            <b>
                              [{index + 1}] {source.name}
                            </b>
                            <p>{source.content}</p>
                            <small>
                              Document: {source.document_id} · Chunk: {source.id}
                              <br />
                              Version {source.version} · Indexed{' '}
                              {formatDocumentDateTime(source.updated_at)}
                            </small>
                          </article>
                        ))}
                      </details>
                    )}
                  </>
                ) : turn.error ? (
                  <p className="error" role="alert">
                    {turn.error}
                  </p>
                ) : (
                  <p>
                    <LoaderCircle size={16} className="spin" /> Looking through your documents…
                  </p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <form className="assistant-composer" onSubmit={submit}>
        <label className="sr-only" htmlFor="assistant-question">
          Your question
        </label>
        <textarea
          id="assistant-question"
          placeholder={
            signedIn ? 'Ask a question about your documents…' : 'Sign in to ask a question'
          }
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={!signedIn || pending}
          maxLength={2000}
        />
        <div>
          <small>Enter to send · Shift+Enter for a new line</small>
          <button
            type="submit"
            aria-label="Send question"
            disabled={!signedIn || pending || !question.trim()}
          >
            {pending ? <LoaderCircle size={18} className="spin" /> : <Send size={18} />}
          </button>
        </div>
      </form>
    </section>
  );
}
