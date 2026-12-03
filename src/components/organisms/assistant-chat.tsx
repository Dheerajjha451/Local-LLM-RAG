'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Send, LoaderCircle, RotateCcw, Square } from 'lucide-react';
import { Streamdown } from 'streamdown';
import type { ChatResponse } from '@/types';
import { formatDocumentDateTime } from '@/helpers/format-document-date';
import { readChatStream } from '@/lib/rag/chat-stream';

type Turn = {
  id: string;
  question: string;
  response?: ChatResponse;
  error?: string;
  complete?: boolean;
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
  const activeRequests = useRef(new Set<AbortController>());
  useEffect(() => {
    const active = activeRequests.current;
    return () => {
      for (const request of active) request.abort();
      active.clear();
    };
  }, []);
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
    const controller = new AbortController();
    requestRef.current = controller;
    activeRequests.current.add(controller);
    try {
      const previousQuestions = turns
        .filter((turn) => turn.response && turn.complete)
        .slice(-4)
        .map((turn) => turn.question);
      const previousSourcedTurn = [...turns]
        .reverse()
        .find((turn) => turn.complete && turn.response?.sources.length);
      const previousAnswer = previousSourcedTurn?.response?.answer.slice(0, 1500);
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
        // The answer is complete before the optional citation assessment finishes.
        if (event.type === 'citation-checking' && requestRef.current === controller) {
          requestRef.current = null;
          setPending(false);
        }
        setTurns((previous) =>
          previous.map((turn) => {
            if (turn.id !== id) return turn;
            const current = turn.response || { answer: '', sources: [] };
            if (event.type === 'sources')
              return {
                ...turn,
                response: { ...current, sources: event.sources },
              };
            if (event.type === 'delta')
              return { ...turn, response: { ...current, answer: current.answer + event.text } };
            if (event.type === 'done' || event.type === 'citation-checking')
              return { ...turn, complete: true };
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
                error: controller.signal.aborted
                  ? 'Response stopped.'
                  : error instanceof Error
                    ? error.message
                    : 'Could not get an answer.',
              }
            : turn,
        ),
      );
    } finally {
      activeRequests.current.delete(controller);
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPending(false);
      }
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
              onClick={() => {
                for (const request of activeRequests.current) request.abort();
                activeRequests.current.clear();
                setTurns([]);
              }}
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
          {pending ? (
            <button
              type="button"
              aria-label="Stop generating"
              title="Stop generating"
              onClick={() => requestRef.current?.abort()}
            >
              <Square size={17} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send question"
              disabled={!signedIn || !question.trim()}
            >
              <Send size={18} />
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
