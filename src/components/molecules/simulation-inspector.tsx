import { useState } from 'react';

type Props = { stage: number; name: string; chunks: string[]; documentId: string };

export function SimulationInspector({ stage, name, chunks, documentId }: Props) {
  const [viewer, setViewer] = useState('owner');
  const [query, setQuery] = useState('');
  const tokens = query.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
  const matches = chunks
    .map((content, index) => ({
      content,
      index,
      hits: tokens.filter((token) => content.toLowerCase().includes(token)).length,
    }))
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  return (
    <div className="simulation-inspector">
      {stage === 3 && (
        <>
          <h3>Inside the embedding model</h3>
          <div className="simulation-metrics">
            <div>
              <b>{chunks.length}</b>
              <span>passages in</span>
            </div>
            <div>
              <b>384</b>
              <span>numbers per vector</span>
            </div>
            <div>
              <b>~22.7M</b>
              <span>model parameters</span>
            </div>
          </div>
          <p>
            In the workspace, all-minilm converts each passage into a semantic vector. Similar
            meanings sit closer together. This walkthrough does not generate embeddings.
          </p>
          <pre>
            {JSON.stringify(
              {
                model: 'all-minilm',
                input: chunks[0],
                expected_output_shape: [chunks.length, 384],
                embedding: 'Not computed in the walkthrough',
              },
              null,
              2,
            )}
          </pre>
        </>
      )}
      {stage === 4 && (
        <>
          <h3>A row in the vector database</h3>
          <pre>
            {JSON.stringify(
              {
                document_id: documentId,
                chunk_id: `${documentId}-chunk-1`,
                name,
                content: chunks[0],
                embedding: 'vector(384) — generated in the real workspace',
                access: 'owner or explicit document grant',
              },
              null,
              2,
            )}
          </pre>
          <label className="simulation-field">
            Inspect access as
            <select value={viewer} onChange={(event) => setViewer(event.target.value)}>
              <option value="owner">Document owner</option>
              <option value="shared">User with a document grant</option>
              <option value="other">User without permission</option>
            </select>
          </label>
          <p role="status">
            {viewer === 'other'
              ? 'Denied: this user receives no chunks from this document.'
              : 'Allowed: this user can retrieve this document’s chunks.'}
          </p>
          <small>
            This is an illustration of the permission rule, not a database authorization check.
          </small>
        </>
      )}
      {stage === 5 && (
        <>
          <h3>Find a passage and inspect its source</h3>
          <p>
            Try a word from your sample, such as “refund”, “leave”, or “password”. This local
            keyword preview shows how evidence reaches an answer; the real workspace uses semantic
            search and Qwen 2.5 (~1.54 billion parameters).
          </p>
          <label className="simulation-field">
            Search the selected sample
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Enter a topic from the document"
              maxLength={300}
            />
          </label>
          <div aria-live="polite">
            {query.trim() &&
              (matches.length ? (
                matches.slice(0, 3).map(({ content, index }) => (
                  <article className="simulation-evidence" key={index}>
                    <b>Source excerpt [{index + 1}]</b>
                    <p>{content}</p>
                    <small>
                      Document: {documentId} · Chunk: {documentId}-chunk-{index + 1}
                    </small>
                  </article>
                ))
              ) : (
                <p>No keyword match. Try a word visible in the source document.</p>
              ))}
          </div>
          <p>
            The real assistant receives permitted passages, the question, and grounding
            instructions. It should cite evidence and acknowledge missing information. The excerpt
            above is not an AI-generated answer.
          </p>
        </>
      )}
    </div>
  );
}
