'use client';

import type { LabDocument } from '@/types/simulation';
import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { examples } from '@/constants/simulation';
import { documentChunks, searchSimulation } from '@/lib/simulation/search';

const RetrievalCanvas = dynamic(() => import('@/components/molecules/retrieval-canvas'), {
  ssr: false,
  loading: () => <div className="lab-canvas pipeline-loading">Loading canvas…</div>,
});

export function RetrievalLab() {
  const [documents, setDocuments] = useState<LabDocument[]>([]);
  const [name, setName] = useState('My document');
  const [text, setText] = useState('');
  const [selected, setSelected] = useState('');
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [viewer, setViewer] = useState('owner');
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('Choose a sample or paste some text, then select Insert.');
  const pending = documents.some((doc) => doc.phase < 2);
  const results = useMemo(
    () => searchSimulation(documents, submitted, viewer),
    [documents, submitted, viewer],
  );
  function step() {
    setDocuments((current) => {
      const next = current.find((doc) => doc.phase < 2);
      return current.map((doc) => (doc.id === next?.id ? { ...doc, phase: doc.phase + 1 } : doc));
    });
  }
  useEffect(() => {
    if (!playing || !pending) return;
    const timer = setTimeout(step, 1100);
    return () => clearTimeout(timer);
  }, [playing, pending, documents]);
  useEffect(() => {
    if (!pending) setPlaying(false);
  }, [pending]);
  function insert(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !text.trim()) {
      setMessage('Enter a name and some document text.');
      return;
    }
    if (documents.length >= 6) {
      setMessage('This classroom canvas supports six documents. Remove one to add another.');
      return;
    }
    if (documents.some((doc) => doc.text === text.trim())) {
      setMessage('That document is already on the canvas. Duplicate insertion was skipped.');
      return;
    }
    const id = crypto.randomUUID();
    setDocuments((current) => [
      ...current,
      { id, name: name.trim(), text: text.trim(), phase: 0, shared: false },
    ]);
    setSelected(id);
    setMessage('Inserted. Select Step to create chunks, then Step again to index them.');
  }
  const inspectedDoc = documents.find((doc) => doc.id === selected);
  const inspectedChunk = documents
    .filter((doc) => doc.phase > 0)
    .flatMap(documentChunks)
    .find((chunk) => chunk.id === selected);
  return (
    <section className="retrieval-lab" aria-label="Interactive retrieval simulator">
      <div className="lab-heading">
        <div>
          <span className="landing-kicker">BUILD • STEP • SEARCH</span>
          <h2>Your RAG workbench</h2>
          <p>
            Insert documents and watch the graph grow. Click any document or chunk to inspect it.
          </p>
        </div>
        <span className="lab-badge">Runs in your browser</span>
      </div>
      <p className="lab-disclosure">
        Real text chunking and MiniSearch retrieval; simulated indexing stages and access rules. No
        embedding model, AI answer, or Supabase connection runs here. Text stays on this page and
        clears on reload.
      </p>
      <div className="lab-workspace">
        <form className="lab-editor" onSubmit={insert}>
          <label>
            Load a sample
            <select
              defaultValue=""
              onChange={(event) => {
                const sample = examples[Number(event.target.value)];
                if (sample) {
                  setName(sample.name);
                  setText(sample.text);
                }
              }}
            >
              <option value="" disabled>
                Choose a document
              </option>
              {examples.map((sample, i) => (
                <option value={i} key={sample.name}>
                  {sample.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Document name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
            />
          </label>
          <label>
            Document text
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={3000}
              required
              placeholder="Paste text, or select a sample above…"
            />
          </label>
          <small>{text.length} / 3,000 characters</small>
          <button type="submit" disabled={documents.length >= 6}>
            Insert document
          </button>
          <p>
            1. Insert → 2. Step through chunking and indexing → 3. Search for a word from your
            document.
          </p>
        </form>
        <div className="lab-visual">
          <div className="lab-actions">
            <button
              disabled={!pending}
              onClick={() => {
                setPlaying(false);
                step();
              }}
            >
              Step
            </button>
            <button disabled={!pending} onClick={() => setPlaying(!playing)}>
              {playing ? 'Pause' : 'Run'}
            </button>
            <button
              disabled={!documents.length}
              onClick={() => {
                setDocuments([]);
                setPlaying(false);
                setSelected('');
                setSubmitted('');
                setMessage('Canvas cleared. Insert a document to start again.');
              }}
            >
              Clear canvas
            </button>
            <span>
              {documents.length} documents ·{' '}
              {documents.filter((doc) => doc.phase > 0).flatMap(documentChunks).length} chunks
            </span>
          </div>
          {!documents.length && (
            <p className="lab-empty">
              Your canvas is empty. Insert your first document using the editor.
            </p>
          )}
          <RetrievalCanvas
            documents={documents}
            matches={results.map((hit) => hit.id)}
            queried={Boolean(submitted)}
            viewer={viewer}
            onInspect={setSelected}
          />
          <p className="lab-status" role="status">
            {playing ? 'Running: creating chunks, then adding them to the search index…' : message}
          </p>
        </div>
      </div>
      <div className="lab-bottom">
        <section className="lab-inspect">
          <h3>Inspect & modify</h3>
          <label>
            Select a document
            <select
              value={inspectedDoc?.id || ''}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">Select from canvas or list</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </label>
          {inspectedDoc && (
            <>
              <p>
                <b>{inspectedDoc.name}</b> ·{' '}
                {['Inserted', 'Chunked', 'Indexed'][inspectedDoc.phase]}
              </p>
              <small>Document ID: {inspectedDoc.id}</small>
              <label className="lab-checkbox">
                <input
                  type="checkbox"
                  checked={inspectedDoc.shared}
                  onChange={(event) =>
                    setDocuments((current) =>
                      current.map((doc) =>
                        doc.id === selected ? { ...doc, shared: event.target.checked } : doc,
                      ),
                    )
                  }
                />
                Share with simulated visitor
              </label>
              <button
                onClick={() => {
                  setDocuments((current) => current.filter((doc) => doc.id !== selected));
                  setSelected('');
                  setMessage('Document and its chunks removed. Search results were updated.');
                }}
              >
                Delete document
              </button>
            </>
          )}
          {inspectedChunk && (
            <article>
              <b>{inspectedChunk.name}</b>
              <p>{inspectedChunk.content}</p>
              <small>Chunk ID: {inspectedChunk.id}</small>
            </article>
          )}
          {!inspectedDoc && !inspectedChunk && (
            <p>
              Select a document to change access or delete it. Select a chunk to read its exact
              text.
            </p>
          )}
        </section>
        <section className="lab-search">
          <h3>Find evidence</h3>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(query.trim());
            }}
          >
            <label>
              Search as
              <select value={viewer} onChange={(event) => setViewer(event.target.value)}>
                <option value="owner">Owner — all documents</option>
                <option value="visitor">Visitor — shared documents only</option>
              </select>
            </label>
            <label>
              Query
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={300}
                required
                placeholder="e.g. refund, annual leave, password"
              />
            </label>
            <button disabled={!query.trim()}>Find</button>
          </form>
          <div aria-live="polite">
            {submitted && (
              <p>
                {results.length} matches for “{submitted}”. Highlighted paths show retrieved chunks.
              </p>
            )}
            {submitted && !results.length && (
              <p>Index a document first, check its access, and try a word from its text.</p>
            )}
            {results.map((hit, index) => (
              <article className="simulation-evidence" key={hit.id}>
                <button onClick={() => setSelected(hit.id)}>
                  [{index + 1}] {hit.name}
                </button>
                <p>{hit.content}</p>
                <small>
                  Lexical score: {hit.score.toFixed(2)} · Chunk: {hit.id}
                </small>
              </article>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
