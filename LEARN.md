# Learn how Context Studio works

Follow the [README setup](README.md#getting-started) first. Apply migrations 001, 003, 004, 005, 006, 007, 008, 009 and 010, configure Supabase Auth and invitation redirects, pull the Ollama models, and run both the application and ingestion worker.

## 1. Organize state and authenticate

Next.js routes live in `src/app`, reusable UI in `src/components`, styles in `src/styles`, and service and RAG logic in `src/lib`. Zustand stores shared UI and selected workspace state in `src/store`; TanStack Query handles server data, cache keys and invalidation. Supabase Auth supplies the caller's session, which the dashboard and API routes validate. `/simulation` is public; `/app` requires sign-in.

## 2. Create a workspace and invite a member

`src/app/api/workspaces/route.ts` creates a workspace whose creator is an admin. The workspace selector limits requests to a selected membership. `src/app/api/workspaces/invitations/route.ts` creates a hashed, expiring, email-bound invitation and asks Supabase Auth to email a sign-in link. The recipient visits `/invite` and accepts it with the matching verified email. Admins can list and remove members. Membership does not grant access to all documents: document owners grant individual access separately.

**Try it:** With two test accounts, invite the second account and accept its link. Confirm it cannot see the first account's private file until granted access, then remove its membership and confirm access disappears. Use a disposable Supabase project and ordinary authenticated sessions, never a service-role client, to verify user permissions.

## 3. Queue an upload

The upload API validates the selected workspace and file, hashes the original and uploads it to private staging storage. Migration 008 enqueues the job and allocates a version transactionally. Duplicate content for the same workspace and owner returns the existing job or document. The document list shows ingestion state. An update retains the previous searchable version until the new one is published.

**Try it:** Upload a small text document. Observe the queued and ready states with the worker running, then upload it again. Stop the worker and submit another document to observe a queued job; restart the worker to process it.

## 4. Extract, chunk and embed

`src/lib/ingestion/worker.ts` claims a job with a renewable lease, downloads and verifies its file, and calls `src/lib/rag/extract.ts` to parse its text. PDF extraction, Mammoth, SheetJS and Tesseract.js handle supported formats. Scanned PDFs need separate OCR. Spreadsheet content is converted to text.

`src/lib/rag/chunk.ts` creates passages of up to 420 characters, with approximately 15% overlap from the previous chunk. LangChain’s Ollama embeddings integration calls `all-minilm` to generate 384-dimensional vectors. The worker stages batches of up to 16 and calls a lease-checked transaction to publish a complete version. Expired leases are retried with bounded attempts; terminal file cleanup is performed by the worker. An uncertain enqueue result may leave an orphan object for an operator to reconcile.

**Try it:** In `/simulation`, select a document and step through chunking. Chunking is real in the browser; vector values, database writes and permissions are illustrative.

## 5. Search and rank

`src/app/api/chat/route.ts` validates the question and workspace. A follow-up rewrite can use bounded conversation as an untrusted hint. The server retrieves accessible, current-version candidates with pgvector cosine search and English BM25, merges ranked lists with reciprocal-rank fusion, and rechecks evidence under RLS. An optional local MiniLM cross-encoder reranks candidates; the app falls back to fusion when it cannot run. A second evidence check occurs before generation.

**Try it:** Ask a question, inspect its retrieved source cards, and ask a follow-up using a pronoun. Search quality depends on model and document content; test representative queries and permission cases.

## 6. Stream answers and assess citations

LangChain’s ChatOllama streams a Markdown answer using the retrieved excerpts. Source cards show document IDs, chunk IDs, versions and indexing times. An optional local NLI model assesses bounded cited sentences after generation. Its results can be wrong and are not proof of truth. The model is instructed to report contradictory retrieved claims, but may miss conflicts; indexing time does not establish a fact's effective date. Review cited passages.

## 7. Explore taxonomy and local telemetry

The worker classifies new document versions with the bounded keyword rules in `src/lib/rag/topic.ts`. The chat route records only category and retrieval outcome, not question text. Workspace admins can see aggregate question counts and counts of documents they can themselves read. Older versions are labeled Other until reprocessed. These labels and counts are approximate, not an audit trail.

The application also compares a limited set of retrieved sentence pairs with local NLI and gives potential conflicts to the assistant as fallible hints; relevant disagreements should be explained with citations. A negative or unavailable check cannot prove that no conflict exists.

Optional LangSmith traces report only operation timing and generic status; enable them with the server environment variables described in the README. LangChain automatic tracing is disabled to protect source text. Start the optional Docker observability stack as described in [README](README.md#local-observability), enable OTEL in both processes, and open the provisioned Grafana dashboard. Telemetry excludes content and user identifiers. The local stack is a testing baseline, with no configured alert delivery and incomplete coverage of generation.

## 8. Evaluate and verify

`npm run evaluate:retrieval -- path/to/labeled-results.json 5` calculates precision, recall, reciprocal rank, NDCG and hit rate for objects with `id`, `relevant` and `retrieved` chunk IDs. Use held-out, anonymized examples and evaluate authorization and abstention separately.

Run `npm run typecheck`, `npm test`, `npm run format:check`, and `npm run build`. On a disposable real Supabase test project, use `psql "$TEST_DATABASE_URL" -f tests/integration/hybrid_rls.sql` after applying all migrations. This fixture test needs a privileged test connection and rolls back its changes; it must not run against production. Automated tests do not replace actual Supabase, storage, SMTP, concurrent worker, OCR, model and browser tests. Production observability, rate limiting, file scanning, resource controls, stronger injection defenses and a security review remain necessary.
