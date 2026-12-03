import { CheckCircle2, Database, FileText, Sparkles } from 'lucide-react';

import { stages } from '@/constants/architecture';

export function ArchitectureGuide() {
  return (
    <section className="architecture-guide">
      <div className="guide-intro">
        <span className="landing-kicker">PROJECT DOCUMENTATION</span>
        <h1>How Context works</h1>
        <p>
          This workspace uses local Ollama models for inference, Supabase for identity and
          permissions, and pgvector for semantic search.
        </p>
      </div>
      <div className="architecture-map">
        <div className="map-node">
          <FileText size={18} />
          <b>Source file</b>
          <small>PDF · DOCX · XLSX · image</small>
        </div>
        <i />
        <div className="map-node">
          <Database size={18} />
          <b>Postgres + pgvector</b>
          <small>chunks · embeddings · ACL</small>
        </div>
        <i />
        <div className="map-node">
          <Sparkles size={18} />
          <b>Local Ollama</b>
          <small>retrieval answer</small>
        </div>
      </div>
      <div className="guide-grid">
        <div>
          <h2>RAG simulation</h2>
          <div className="stage-list">
            {stages.map(({ icon: Icon, name, detail }) => (
              <article key={name}>
                <div>
                  <Icon size={17} />
                </div>
                <section>
                  <h3>{name}</h3>
                  <p>{detail}</p>
                </section>
              </article>
            ))}
          </div>
        </div>
        <aside className="model-card">
          <h2>Runtime</h2>
          <dl>
            <dt>Embeddings</dt>
            <dd>all-minilm · ~22.7 million parameters</dd>
            <dt>Model settings</dt>
            <dd>Defaults; configurable via environment variables</dd>
            <dt>Vector size</dt>
            <dd>384 dimensions</dd>
            <dt>Answer model</dt>
            <dd>qwen2.5:1.5b · ~1.54 billion parameters</dd>
            <dt>Local reranker</dt>
            <dd>MiniLM cross-encoder · quantized, optional</dd>
            <dt>Search</dt>
            <dd>BM25 + semantic search + rank fusion</dd>
            <dt>Vector search</dt>
            <dd>pgvector cosine + HNSW</dd>
            <dt>Access control</dt>
            <dd>Supabase Auth + RLS</dd>
            <dt>Idempotency</dt>
            <dd>SHA-256 per owner and file</dd>
          </dl>
          <div className="guide-note">
            <CheckCircle2 size={17} />
            Ollama processes embeddings and answers. The cross-encoder runs locally after its model
            weights are downloaded. The browser never receives a service-role key.
          </div>
        </aside>
      </div>
      <div className="guide-details">
        <article>
          <h2>Ingestion state</h2>
          <p>
            Documents move through <code>processing</code>, <code>ready</code>, or{' '}
            <code>failed</code>. A duplicate file hash returns the existing document. Re-uploading a
            failed document clears it and retries ingestion.
          </p>
        </article>
        <article>
          <h2>Citations</h2>
          <p>
            The answer panel lists retrieved excerpts, document and chunk IDs, versions, and
            indexing times. Citation-number checks cannot verify whether a passage supports a claim;
            review the evidence.
          </p>
        </article>
        <article>
          <h2>Limits</h2>
          <p>
            Uploads are capped at 10 MB; chunks are processed in batches of 16. Large workloads
            should use a background queue. Scanned PDFs need OCR before upload.
          </p>
        </article>
      </div>
    </section>
  );
}
