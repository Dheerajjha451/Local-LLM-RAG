# Learn how Context Studio works

This guide walks through the implementation in the order a document moves through the application. It describes the current code, including its limits; it is not a tutorial for deploying a production security boundary without additional review.

## 1. Set up the application

Start with [the README setup](README.md#getting-started): install Node dependencies, create a Supabase project, apply `supabase/migrations/001_initial.sql`, `supabase/migrations/003_document_versions.sql`, `supabase/migrations/004_hybrid_search.sql`, and `supabase/migrations/005_bm25_search.sql`, configure `.env.local`, install Ollama, and pull `all-minilm` and `qwen2.5:1.5b`.

The application uses the Next.js App Router. `src/app` contains pages and API route handlers. Shared UI is organized into `src/components/atoms`, `molecules`, `organisms`, and `ui`; styles are grouped under `src/styles`. Zustand stores the selected dashboard section and TanStack Query manages document requests and mutations.

**Try it:** Open `/` for the public landing page and `/simulation` for a walkthrough. Open `/app` signed out; the server redirects to `/sign-in`.

## 2. Add authentication

Supabase Auth manages email/password accounts. The sign-in and sign-up forms use the browser client in `src/lib/supabase/browser.ts`. The server client in `src/lib/supabase/server.ts` reads auth cookies, while `src/middleware.ts` refreshes the session for workspace requests. `src/app/app/page.tsx` calls `getUser()` before rendering the dashboard.

If email verification is required, Supabase sends a confirmation link. `src/app/auth/callback/route.ts` exchanges the returned code for a session. Configure the Site URL and allowed callback URLs in your Supabase project.

**Try it:** Register a test account, confirm its email if required, and sign in. Avoid placing real credentials in screenshots or example files.

## 3. Define storage and permissions

`supabase/migrations/001_initial.sql` enables pgvector and creates three main tables:

- `documents`: owner, filename, content hash, processing status, count, and timestamps.
- `document_chunks`: document ID, position, text, and a `vector(384)` embedding.
- `document_access`: explicit grants to other Supabase user IDs.

A unique `(owner_id, content_hash)` pair prevents duplicate ingestion for the same owner. Chunk rows have unique document and chunk positions. An HNSW index using `vector_cosine_ops` supports vector search.

RLS policies allow owners to manage their documents and grant access. Recipients can read accessible ready documents and their passages. `match_chunks` is a security-invoker function, so search runs with the requesting user's permissions. Review and test policies for your own deployment.

**Try it:** In a test project, use two accounts. Confirm the second cannot see the first account's document until the owner grants that user's UUID, then confirm access disappears after revocation. Do not use a service-role client to test user-level permissions.

`003_document_versions.sql` adds versioned chunks, indexing timestamps, and transactional publication. It preserves document IDs and grants while an update is processed. Search returns only the current published version; older chunks remain in the database until the document is deleted. `002_workspace_foundation.sql` is unfinished groundwork. It does not add working invitations, analytics, or complete tenant isolation. The current application uses migrations 001, 003, 004, and 005.

## 4. Ingest a document

The upload route is `src/app/api/documents/route.ts`. It validates the signed-in caller and upload, calculates a SHA-256 content hash, creates a processing record, extracts text, chunks it, creates embeddings, and saves the rows. The UI reflects `processing`, `ready`, or `failed` status.

`src/lib/rag/extract.ts` delegates parsing to packages: PDF text extraction, Mammoth for DOCX, SheetJS for spreadsheet text, and Tesseract.js for image OCR. Plain text, CSV, Markdown, and JSON are read as text. OCR language data can be downloaded on first use. Original uploads are not retained.

**Try it:** Upload a small text file. Inspect the document status and chunk count. Upload the same file again with the same account to see the duplicate behavior. A failed document can be uploaded again to retry; a record stuck in `processing` after interruption may need to be deleted first.

Extraction has limits: scanned PDFs need separate OCR, spreadsheet cells lose their relational structure, and images are only processed for readable text. Uploads are capped at 10 MB and run synchronously; a background worker is needed for robust long-running ingestion.

## 5. Chunk and embed

`src/lib/rag/chunk.ts` splits extracted text into passages, targeting at most 420 characters with approximately 15% overlap based on the actual previous chunk length. It prefers nearby paragraph or sentence boundaries and guarantees forward progress. The overlap retains some context when a fact crosses a boundary.

`src/lib/rag/models.ts` calls Ollama's embedding API with batches of input text and validates that every returned embedding has 384 finite dimensions. The upload route writes embeddings and chunks in batches of 16. The default `all-minilm` model is small enough to run locally, but its short context window motivates conservative chunk sizes.

**Try it:** Select a sample in `/simulation`, press **Step** until chunking, and inspect individual chunks in the graph. The text splitting is real; the displayed vector values are illustrative and no model call is made.

## 6. Search accessible passages

`src/app/api/chat/route.ts` validates incoming questions and bounded conversation history with Zod. For a follow-up, `resolveQuestion` can ask the chat model to rewrite the question as a standalone search query; the previous answer is only an untrusted subject hint, not evidence.

The server embeds the rewritten and, when different, original question. It calls `match_chunks` for vector matches and `search_chunks_lexical` for BM25-ranked English full-text matches. BM25 corpus statistics are computed from only the user’s accessible, current-version chunks. Both use RLS and only current document versions. Reciprocal-rank fusion merges the ranked lists without mixing their score scales; a previous question can act as a fallback search hint for some pronoun-based follow-ups. By default a local quantized cross-encoder reranks up to 10 authorized candidates; if it fails to load, ranking falls back to reciprocal-rank fusion. `RERANK_ENABLED=false` disables it. The first use downloads model weights; inference runs locally.

**Try it:** Ask a question about a ready document, then inspect the source cards. Try a follow-up that uses a pronoun. Retrieval may still fail, especially with a small embedding model; name the subject explicitly when needed.

## 7. Generate an answer and show citations

`answer` in `src/lib/rag/models.ts` gives Qwen the question, numbered excerpts, and instructions to answer from those excerpts, cite sources, and treat source text as untrusted. `src/components/organisms/assistant-chat.tsx` receives newline-delimited source and answer events, renders the answer incrementally as Markdown, and presents the retrieved sources with document and chunk IDs. If generation is interrupted, partial text remains visible with an error and is excluded from follow-up history. Retrieval and question rewriting happen before answer streaming begins.

Citations include the version and indexing timestamp. When retrieved sources conflict, the prompt asks the model to explain and cite both sides rather than decide based only on indexing time; it can still miss newer evidence or misinterpret a conflict. Indexing dates do not establish when underlying facts became true. The model can still hallucinate or cite incorrectly; source cards represent retrieved passages and are not a guarantee that each claim is supported. Conversations currently remain in the browser session rather than a persistent conversation store.

**Try it:** Compare a generated statement with its cited passage, then ask for something absent from the document. Observe whether the assistant acknowledges that the information is missing.

## 8. Explore the simulation

The public simulator in `src/components/organisms/simulation-studio.tsx` animates a React Flow pipeline and document/chunk diagram. Select a sample and use **Run** or **Step**. The sample question and text are provided locally. Chunking uses the application helper; retrieval uses the browser-side MiniSearch library and lexical scores.

The vector values, Postgres rows, permissions, and extractive answer are explicitly simulated. No Ollama, Supabase, or real pgvector calls occur on that page. The owner/visitor switch illustrates access behavior and does not change application permissions.

## 9. Evaluate retrieval

`src/lib/rag/evaluation.ts` calculates precision@K, recall@K, reciprocal rank, binary NDCG@K, and hit rate for labeled results. Prepare a JSON array of objects with `id`, `relevant` (gold chunk IDs), and `retrieved` (ranked chunk IDs), then run:

```bash
npm run evaluate:retrieval -- path/to/labeled-results.json 5
```

Create separate development and held-out datasets, using permission-appropriate evidence and anonymized queries. Metrics for cases with no relevant evidence are reported as null for recall, reciprocal rank, NDCG and hit rate; evaluate abstention and authorization separately. These metrics do not measure answer correctness or citation faithfulness.

## 10. Verify and extend

```bash
npm run typecheck
npm test
npm run format:check
npm run build
```

Tests cover chunking, conversation validation, intent, simulation search, landing markup, and selected hydration paths. These do not replace end-to-end tests with real Supabase users, RLS, OCR, and Ollama.

For a production deployment, plan a durable ingestion worker with retries, rate limiting, file scanning, OCR resource limits, observability, stronger injection defenses, tenant and RLS tests, and a security review. Set up a secured Ollama service reachable by the application, or deliberately integrate another inference provider. Review model and dependency licenses separately from this repository's MIT license.

### Retrieval access integration test

On a disposable Supabase **test** project with migrations 001, 003, 004, and 005 applied, connect with a privileged PostgreSQL test account and run `psql "$TEST_DATABASE_URL" -f tests/integration/hybrid_rls.sql`. The test creates temporary users and document fixtures inside a rolled-back transaction, switches into the authenticated role, and checks that both BM25 and vector search enforce document access and exclude older versions. Never run fixture-creation tests against production. This validates document ACLs, not tenant isolation. The test was checked locally with vector operations stubbed; verify it against the actual Supabase/pgvector version used in your test project.
