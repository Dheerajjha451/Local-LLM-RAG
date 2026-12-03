# Context architecture

## Request flow

1. A signed-in Supabase user uploads a supported file.
2. The server derives a SHA-256 file hash. The `(owner_id, content_hash)` unique key makes ingestion idempotent.
3. A parser extracts text. XLS/XLSX sheets become labeled CSV; images use OCR.
4. Text is split into 420-character chunks with approximately 15% overlap, sized for the compact `all-minilm` local embedding model.
5. Ollama produces 384-dimensional vectors. Chunks are stored in Supabase Postgres with `pgvector` HNSW cosine indexing.
6. A question gets the same embedding. `match_chunks` retrieves up to five permitted chunks using the caller's Supabase JWT and RLS.
7. `qwen2.5:1.5b` receives retrieved text and returns a grounded answer. The UI shows excerpt, match score, document ID, and chunk ID.

## Models

| Use        | Model          | Runtime                |
| ---------- | -------------- | ---------------------- |
| Embeddings | `all-minilm`   | Ollama, 384 dimensions |
| Answers    | `qwen2.5:1.5b` | Ollama, local          |

## Security

Supabase Auth supplies the user identity. Documents and chunks use Row-Level Security: owners can manage a source; explicitly granted users can retrieve it. Service-role credentials are not sent to browsers.

## Operational limits

The current synchronous implementation allows files up to 10 MB and processes chunks in batches of 16. Large documents can still exceed request or hosting timeouts; move extraction and embedding to a durable queue for larger workloads.
