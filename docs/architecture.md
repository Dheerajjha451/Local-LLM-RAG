# Architecture

The application authenticates each request with Supabase Auth and checks the selected workspace using the caller's session. Workspace membership is necessary but not sufficient for document access: Postgres RLS also requires ownership or an explicit document grant. Retrieval functions run as the caller and only search current, ready versions in the selected workspace.

```mermaid
flowchart LR
 U[Authenticated member] --> UP[Upload and SHA-256]
 UP --> S[Private temporary storage]
 UP --> J[Queued job]
 S --> W[Leased ingestion worker]
 J --> W
 W --> E[Extract and normalize]
 E --> X[Approximate taxonomy labels]
 X --> C[Overlapping chunks]
 C --> M[Ollama all-minilm embeddings]
 M --> T[Stage chunks and vectors]
 T --> P[Atomic version publication]
 P --> DB[(Supabase Postgres and pgvector)]
 U --> Q[Question and bounded history]
 Q --> H[Optional question rewrite]
 H --> V[Vector retrieval under RLS]
 H --> B[BM25 retrieval under RLS]
 DB --> V
 DB --> B
 V --> F[Rank fusion]
 B --> F
 F --> R[Evidence recheck and local reranking]
 R --> D[Bounded disagreement check]
 D --> L[Ollama Qwen answer stream]
 L --> N[Optional local citation assessment]
```

## Ingestion

`src/app/api/documents/route.ts` validates a file, computes its SHA-256, uploads it to private staging storage, and calls the transactional enqueue function in migration 008. The workspace/owner/hash combination provides duplicate protection. Explicit updates create a new version; failed initial jobs may be retried without deleting their history.

Run `npm run worker:ingest` as a persistent trusted process. `src/lib/ingestion/worker.ts` claims jobs using leases and database locks, verifies the file hash, extracts text, chunks it with about 15% overlap, and embeds batches of up to 16. Staging and publication check the current lease and workspace membership. Publication verifies chunk completeness and atomically switches the current version. The previous version remains searchable until that transaction succeeds. Expired leases can be reclaimed, attempts are bounded, and terminal job storage is cleaned up by the worker. An interrupted request with an uncertain enqueue outcome can leave an orphaned staging object; automatic orphan reconciliation is not implemented.

## Retrieval and answer

`src/app/api/chat/route.ts` validates the request and workspace, embeds the question, and runs pgvector cosine and English BM25 searches under the user's RLS. Reciprocal-rank fusion combines the rankings. Authorized evidence is revalidated before local cross-encoder reranking and again before answer generation; if the cross-encoder is unavailable the fused order is used. BM25 computes corpus statistics over visible current chunks, which needs large-corpus benchmarking. Question rewriting uses bounded prior conversation only as an untrusted hint.

Qwen streams a Markdown answer and numbered source references. A local NLI model can assess whether cited passages appear to support sentences after generation. This is an imperfect heuristic, limited in number of sentences and evidence pairs, and may be unavailable or produce incorrect judgments. It does not establish factual truth or guarantee conflict detection. Time indexed is not the effective date of a fact. Access rechecks reduce but do not eliminate revocation races, and already-disclosed content cannot be recalled.

## Workspaces and invitations

Migration 006 adds workspace-scoped documents and RLS. Migration 007 adds admin-issued, expiring, hashed, email-bound invitation tokens. Recipients authenticate with the verified invited email; acceptance adds workspace membership, while individual document access remains separately granted. Workspace creators are admins. Admins can list and remove members; removal revokes relevant document grants and pending invitations. The application and SQL must both be updated before use.

Zustand stores the current workspace ID and dashboard UI selection. TanStack Query caches workspace and document data, keyed by workspace, and mutations invalidate affected queries. Admin analytics aggregate question topics and retrieval outcomes without storing question text; document counts obey the viewer’s document RLS. Labels are approximate. Events are retained for up to 90 days when the worker runs. The public simulation uses local sample data, real chunking and browser lexical search; its vectors, database, access checks and answer are illustrations, not live operations.

## Models

| Role                        | Default                         | Runtime                      |
| --------------------------- | ------------------------------- | ---------------------------- |
| Embedding                   | `all-minilm`, 384 dimensions    | Ollama                       |
| Answer and question rewrite | `qwen2.5:1.5b`                  | Ollama                       |
| Reranking                   | `Xenova/ms-marco-MiniLM-L-6-v2` | Local Transformers.js / ONNX |
| Citation assessment         | `Xenova/nli-deberta-v3-xsmall`  | Local Transformers.js / ONNX |

Model downloads and OCR language data may require network access initially. Never expose the worker service-role key to the browser. Real Supabase, storage, SMTP, concurrent behavior, model quality and security must be verified in the deployment environment. See [the capability inventory](rag-status.md).

## Observability

LangChain’s Ollama integration provides embedding and streaming chat calls. LangChain automatic tracing is disabled to avoid exposing source content; an optional redacted LangSmith client sends operation timing and generic status only. Optional OpenTelemetry exports operation timings and traces to a local Collector, Prometheus, Tempo and Grafana. Only fixed operation and outcome attributes are exported; raw prompts, sources, user identifiers and exception text are excluded. The retrieval span ends before generation; a separate answer-generation span covers streaming. The local Compose setup and alerts require hardening, wider instrumentation and an alert delivery channel for production. See the README for commands and retention.
