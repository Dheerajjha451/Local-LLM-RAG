# Context Studio architecture

Context Studio has two server-side paths: indexing uploaded documents and answering questions. The public simulation is a separate browser-only illustration and does not access the user's documents, database, or models.

```mermaid
flowchart LR
  U[Authenticated user] --> I[Upload or update document]
  I --> E[Extract and normalize text]
  E --> C[Chunk: up to 420 characters, ~15% overlap]
  C --> M[Ollama: all-minilm embeddings]
  M --> DB[(Supabase Postgres: chunks, versions, pgvector)]
  U --> Q[Question + bounded history]
  Q --> H[Optional standalone-question rewrite]
  H --> V[pgvector cosine retrieval]
  H --> B[BM25 keyword retrieval]
  DB --> V
  DB --> B
  V --> F[Reciprocal-rank fusion]
  B --> F
  F --> A[Revalidate access and version]
  A --> R[Local cross-encoder or RRF fallback]
  R --> A2[Revalidate selected evidence]
  A2 --> L[Ollama: Qwen answer stream]
  L --> S[Answer and retrieved passage cards]
```

## Ingestion and version publication

1. `src/app/api/documents/route.ts` authenticates the user, checks the upload size, and hashes the original bytes. A unique owner/hash pair makes initial uploads idempotent for that owner. Extracted null characters are removed before chunking.
2. `src/lib/rag/extract.ts` delegates extraction to file-specific packages. Images use English OCR; scanned PDFs must be OCRed separately, and tables are converted to text rather than stored as structured tables.
3. `src/lib/rag/chunk.ts` creates at most 420-character passages with approximately 15% overlap of the previous passage. These are character lengths, not token counts, and overlap does not guarantee that all context is retained.
4. `src/lib/rag/models.ts` sends batches to Ollama `all-minilm`; vectors must contain 384 finite values. Chunks and embeddings are saved in batches of 16 to `document_chunks`. The original file is not retained.
5. For an explicit update, `begin_document_version` allocates a pending version under a document lock. `complete_document_version` checks the chunk count and publishes the version in one transaction. The old version remains searchable until publication; grants remain associated with the document. A failed update normally retains the prior version. A crash can leave a pending version needing administrative recovery.

## Retrieval and generation

- A validated question and a bounded amount of prior conversation enter `src/app/api/chat/route.ts`. Follow-up rewriting may use the prior answer as an untrusted subject hint; it is not treated as evidence.
- The route embeds the question with the same embedding model and queries `match_chunks` for cosine candidates. `search_chunks_lexical` computes BM25 scores for English full-text candidates. Both SQL functions are `security invoker`, use the caller's JWT/RLS, and restrict results to ready current document versions.
- BM25 uses PostgreSQL English lexemes, with a GIN index for candidate matching. Its corpus statistics are computed from current chunks visible to the caller at query time. This avoids global corpus statistics leaking cross-user information, but scans the visible corpus and needs benchmarking for large deployments. English stemming, stop words, and the query term limit may not work well for all languages or identifiers.
- Reciprocal-rank fusion combines ordered result lists without treating BM25 and cosine values as comparable. The application re-reads document and chunk metadata through RLS and checks IDs, content, and current versions before invoking the local cross-encoder. The default quantized MiniLM cross-encoder reranks up to 10 candidates; it falls back to the fused order if loading fails or times out. The user sees a fallback notice. A second RLS/metadata check occurs before answer generation. These checks reduce the revocation window but cannot eliminate a change that occurs after the last check or retract data already sent to a model.
- Qwen receives the selected excerpts and question. The route streams text while source cards show document and chunk IDs, version, and indexing time. The model is prompted to surface conflicts and cite relevant evidence. A client-side check detects missing or out-of-range numbered citations, but does not establish that a source supports a claim. Indexing time is not necessarily a fact's effective date.

## Models and execution

| Role                        | Default                                    | Runtime                                        |
| --------------------------- | ------------------------------------------ | ---------------------------------------------- |
| Embeddings                  | `all-minilm`, 384 dimensions               | Ollama                                         |
| Reranking                   | `Xenova/ms-marco-MiniLM-L-6-v2`, quantized | Transformers.js/ONNX on the application server |
| Answer and question rewrite | `qwen2.5:1.5b`                             | Ollama                                         |

The reranker downloads weights from Hugging Face on first use; inference runs locally. Set `RERANK_ENABLED=false` to use RRF alone. A model download or server capacity issue can delay a request; the configured Ollama host must be reachable and secured. The reranker is English-oriented and must be evaluated on the intended workload.

## Security boundaries and limitations

The implemented access model is **user and document grant scoped**, not complete multi-tenant workspace isolation. Authentication and RLS are enforced independently of model instructions; service-role credentials are not sent to the browser. Document text is untrusted input. The system does not execute model-suggested tools.

Migrations 001, 003, 004, and 005 are required. Migration 002 is unfinished workspace groundwork. For production, add and verify tenant isolation, durable ingestion and retries, rate limiting, file and OCR resource controls, monitoring, claim-level citation verification, conflict evaluation, and end-to-end tests with real pgvector and multiple authenticated users. See [the capability inventory](rag-status.md) and [learning guide](../LEARN.md).
