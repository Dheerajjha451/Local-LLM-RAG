'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { examples } from '@/constants/simulation';
import { documentChunks, searchSimulation, type LabDocument } from '@/lib/simulation/search';
const Flow = dynamic(() => import('@/components/molecules/process-flow'), {
  ssr: false,
  loading: () => <div className="process-canvas">Loading diagram…</div>,
});
const ChunkGraph = dynamic(() => import('@/components/molecules/retrieval-canvas'), {
  ssr: false,
  loading: () => <div className="lab-canvas">Loading chunk graph…</div>,
});
const details = [
  ['Upload', 'The application checks the file and computes a hash for idempotency.'],
  ['Extract', 'A parser extracts text from the source. This sample already contains text.'],
  [
    'Chunk',
    'The application splits text into overlapping passages, up to 420 characters with approximately 15% overlap.',
  ],
  [
    'Embed',
    'Ollama all-minilm converts each passage to a 384-dimensional embedding. pgvector stores and searches vectors; it does not generate them.',
  ],
  [
    'Store',
    'Each passage is associated with its document ID and an embedding in a Postgres vector(384) column. A pgvector HNSW index supports cosine search.',
  ],
  [
    'Access control',
    'Supabase Auth and row-level security restrict retrieval to the owner or a user with an explicit document grant.',
  ],
  [
    'Retrieve',
    'The real app embeds the question and searches accessible chunks using pgvector cosine distance. This walkthrough uses browser-side lexical search.',
  ],
  [
    'Rank',
    'The app merges retrieved results, removes duplicate chunks and sorts by similarity. It does not currently run a separate reranker model.',
  ],
  [
    'Answer',
    'Qwen receives the question and retrieved passages. Here the preview quotes a matching passage; it is not an AI-generated response.',
  ],
];
export function SimulationStudio() {
  const [sample, setSample] = useState(0);
  const [stage, setStage] = useState(-1);
  const [view, setView] = useState(0);
  const [running, setRunning] = useState(false);
  const [question, setQuestion] = useState(examples[0].question);
  const [viewer, setViewer] = useState('owner');
  const [shared, setShared] = useState(false);
  const [inspected, setInspected] = useState('');
  const [error, setError] = useState('');
  const selected = examples[sample];
  const document = useMemo<LabDocument>(
    () => ({
      id: `sample-${sample + 1}`,
      name: selected.name,
      text: selected.text,
      shared,
      phase: stage >= 4 ? 2 : stage >= 2 ? 1 : 0,
    }),
    [selected, sample, shared, stage],
  );
  const chunks = documentChunks(document);
  const results = useMemo(
    () => (stage >= 6 && question.trim() ? searchSimulation([document], question, viewer) : []),
    [document, stage, question, viewer],
  );
  const inspectedChunk = chunks.find((chunk) => chunk.id === inspected);
  useEffect(() => {
    if (!running) return;
    if (stage >= 8) {
      setRunning(false);
      return;
    }
    const timer = setTimeout(() => {
      setStage(stage + 1);
      setView(stage + 1);
    }, 1300);
    return () => clearTimeout(timer);
  }, [running, stage]);
  function reset() {
    setStage(-1);
    setView(0);
    setRunning(false);
    setInspected('');
    setError('');
  }
  function choose(index: number) {
    if (!examples[index] || running) return;
    reset();
    setSample(index);
    setQuestion(examples[index].question);
  }
  function valid() {
    if (!question.trim()) {
      setError('Enter a question before continuing.');
      return false;
    }
    setError('');
    return true;
  }
  function step() {
    if (!valid()) return;
    setRunning(false);
    const next = Math.min(stage + 1, 8);
    setStage(next);
    setView(next);
  }
  function run() {
    if (running) {
      setRunning(false);
      return;
    }
    if (!valid()) return;
    if (stage === 8) {
      setStage(-1);
      setView(0);
    }
    setRunning(true);
  }
  return (
    <main className="studio">
      <header>
        <Link href="/">← Back to home</Link>
        <Link href="/app">Open workspace →</Link>
      </header>
      <div className="studio-intro">
        <span>INTERACTIVE RAG LAB</span>
        <h1>Explore how RAG works.</h1>
        <p>Choose a document and follow its journey from source text to an answer.</p>
      </div>
      <div className="studio-disclosure">
        Learning simulation: chunking and lexical search run in your browser. Vectors, database
        writes, permissions and AI responses are illustrated. No model or database is called.
      </div>
      <div className="sim-workspace">
        <aside className="sim-controls">
          <h2>Input</h2>
          <p>Choose a sample, then run the flow or advance one step at a time.</p>
          <div className="sim-documents" aria-label="Choose a document">
            {examples.map((item, index) => (
              <button
                type="button"
                key={item.name}
                disabled={running}
                onClick={() => choose(index)}
                aria-pressed={sample === index}
                className={sample === index ? 'selected' : ''}
              >
                <span>
                  0{index + 1} · {item.kind}
                </span>
                <b>{item.name}</b>
                <small>{item.text.length} characters</small>
              </button>
            ))}
          </div>
          <label>
            Question
            <input
              value={question}
              maxLength={300}
              disabled={running}
              onChange={(event) => {
                reset();
                setQuestion(event.target.value);
              }}
            />
          </label>
          <label>
            Search as
            <select
              value={viewer}
              disabled={running}
              onChange={(event) => {
                reset();
                setViewer(event.target.value);
              }}
            >
              <option value="owner">Document owner</option>
              <option value="visitor">Visitor</option>
            </select>
          </label>
          <label className="sim-check">
            <input
              type="checkbox"
              checked={shared}
              disabled={running}
              onChange={(event) => {
                reset();
                setShared(event.target.checked);
              }}
            />{' '}
            Grant visitor access
          </label>
          <div className="sim-buttons">
            <button onClick={run}>
              {running ? 'Pause' : stage >= 0 && stage < 8 ? 'Resume' : 'Run'}
            </button>
            <button onClick={step} disabled={running || stage >= 8}>
              Step
            </button>
          </div>
          <button className="sim-reset" onClick={reset} disabled={running}>
            Reset simulation
          </button>
          {error && <p role="alert">{error}</p>}
        </aside>
        <section className="sim-main">
          <div className="sim-flow-column">
            <div className="sim-head">
              <div>
                <span>PROCESSING FLOW</span>
                <h2>{stage < 0 ? 'Ready to start' : details[view][0]}</h2>
              </div>
              <span>{stage < 0 ? 'Not started' : `${stage + 1} / 9 steps complete`}</span>
            </div>
            <Flow stage={stage} onSelect={setView} />
            <div className="sim-current" role="status">
              <span>{stage < 0 ? 'READY' : `STEP ${view + 1} OF 9`}</span>
              <h3>{details[view][0]}</h3>
              <p>
                {stage < 0
                  ? 'Press Run to watch the full flow or Step to inspect each stage.'
                  : details[view][1]}
              </p>
              {view === 1 && stage >= 1 && (
                <details>
                  <summary>View extracted text</summary>
                  <pre>{selected.text}</pre>
                </details>
              )}
              {view === 2 && stage >= 2 && (
                <p>
                  {chunks.length} chunks created from {selected.name}. Select a chunk in the diagram
                  below to inspect it.
                </p>
              )}
              {view === 3 && stage >= 3 && (
                <div className="sim-vector">
                  <b>Embedding model</b>
                  <span>all-minilm · 384 dimensions · ~22.7M parameters</span>
                  <code>[0.12, −0.04, 0.31, …] × 384</code>
                  <small>Illustrative values, not computed embeddings</small>
                </div>
              )}
              {view === 4 && stage >= 4 && (
                <pre>{`documents → document_chunks → vector(384)\nHNSW index: vector_cosine_ops\nSimilarity = 1 − cosine distance`}</pre>
              )}
              {view === 5 && stage >= 5 && (
                <p>
                  {viewer === 'owner' || shared
                    ? 'Allowed: the simulated user can access this document.'
                    : 'Denied: this simulated visitor cannot access the document.'}
                </p>
              )}
              {view === 6 && stage >= 6 && (
                <p>
                  {results.length} lexical matches for “{question}”.
                </p>
              )}
              {view === 7 && stage >= 7 && (
                <p>
                  {results.length
                    ? results
                        .map((result, i) => `#${i + 1}: ${result.id} (${result.score.toFixed(2)})`)
                        .join(' · ')
                    : 'No accessible passages to rank.'}
                </p>
              )}
            </div>
            <div className="sim-graph-head">
              <div>
                <span>DOCUMENT → CHUNKS → INDEX</span>
                <h3>Inspect the data flow</h3>
              </div>
              <small>Pan and zoom · select a chunk</small>
            </div>
            <ChunkGraph
              documents={stage >= 0 ? [document] : []}
              matches={results.map((result) => result.id)}
              queried={stage >= 6}
              viewer={viewer}
              onInspect={setInspected}
            />
            <div className="sim-inspect">
              {inspectedChunk && stage >= 2 ? (
                <>
                  <b>{inspectedChunk.id}</b>
                  <p>{inspectedChunk.content}</p>
                </>
              ) : (
                <p>
                  {stage < 2
                    ? 'The chunk graph appears after the chunking step.'
                    : 'Select a chunk node to read its content. Highlighted edges indicate search matches.'}
                </p>
              )}
            </div>
          </div>
          <aside className="sim-results-column" aria-label="Simulation results">
            <div className="sim-result-heading">
              <span>ANSWER &amp; EVIDENCE</span>
              <h3>Response</h3>
            </div>
            <p className="sim-query">
              <b>Question</b>
              <br />
              {question || 'Enter a question to begin.'}
            </p>
            {stage >= 8 ? (
              <div className="sim-response">
                <b>Extractive preview · no AI model called</b>
                {results.length ? (
                  <>
                    <p>{results[0].content}</p>
                    <small>
                      Source: {results[0].name}
                      <br />
                      Chunk: {results[0].id}
                    </small>
                  </>
                ) : (
                  <p>No accessible matching passage. Try another question or grant access.</p>
                )}
              </div>
            ) : (
              <p className="sim-waiting">
                {stage >= 6
                  ? `${results.length} matching passages found. Continue to Answer to see the response.`
                  : 'Run the simulation to see the response and its sources.'}
              </p>
            )}
            <div className="sim-retrieval-summary">
              <h4>Retrieval</h4>
              <p>
                <b>Access:</b>{' '}
                {stage >= 5
                  ? viewer === 'owner' || shared
                    ? 'Allowed'
                    : 'Denied'
                  : 'Waiting for ACL check'}
              </p>
              <p>
                <b>Search:</b>{' '}
                {stage >= 6 ? `${results.length} lexical matches` : 'Waiting for retrieval'}
              </p>
              <small>Local MiniSearch scores are lexical, not pgvector cosine similarities.</small>
            </div>
            <div className="sim-database">
              <h3>Ingestion &amp; search index</h3>
              <p>
                Real pipeline: document text → overlapping chunks → Ollama embeddings → pgvector
                HNSW index. At query time, pgvector compares permitted vectors using cosine
                distance.
              </p>
              {stage >= 4 ? (
                <>
                  <p>
                    {chunks.length} illustrative chunk rows · 384 dimensions · no database writes
                    performed.
                  </p>
                  <pre>
                    {JSON.stringify(
                      {
                        table: 'documents',
                        id: document.id,
                        name: document.name,
                        status: 'ready',
                        access: shared ? 'owner and visitor' : 'owner only',
                        index: 'HNSW / vector_cosine_ops',
                        vector_model: 'all-minilm (Ollama)',
                      },
                      null,
                      2,
                    )}
                  </pre>
                  {chunks.map((chunk, index) => (
                    <details key={chunk.id}>
                      <summary>
                        Chunk {index + 1} · {chunk.id}
                      </summary>
                      <pre>
                        {JSON.stringify(
                          {
                            table: 'document_chunks',
                            document_id: document.id,
                            id: chunk.id,
                            content: chunk.content,
                            embedding: 'vector(384) — not computed',
                          },
                          null,
                          2,
                        )}
                      </pre>
                    </details>
                  ))}
                </>
              ) : (
                <p>Run through Store to view example rows and vector fields.</p>
              )}
              {stage >= 6 && (
                <>
                  <h4>Retrieved chunks · lexical scores</h4>
                  <p>
                    MiniSearch ranks the permitted sample text. The real application embeds the
                    question and searches pgvector, then merges and sorts candidates by similarity;
                    no separate reranker model is configured.
                  </p>
                  {results.length ? (
                    results.map((hit, index) => (
                      <details key={hit.id}>
                        <summary>
                          #{index + 1} · {hit.score.toFixed(2)} · {hit.id}
                        </summary>
                        <p>{hit.content}</p>
                      </details>
                    ))
                  ) : (
                    <p>No accessible matching passages.</p>
                  )}
                </>
              )}
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}
