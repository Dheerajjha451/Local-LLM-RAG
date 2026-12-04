# Context Studio

Context Studio is a document question-answering workspace built with Next.js, LangChain, Supabase, pgvector and local Ollama models. It combines semantic and BM25 search, applies workspace and document permissions, and streams answers with source passages. The public `/simulation` illustrates the pipeline without accessing a database or model.

## Features

- Workspace creators are administrators; admins can invite people by email and manage membership. Workspace membership does not automatically grant access to every document.
- Upload or update documents through a durable ingestion queue. A worker extracts text, creates overlapping chunks and embeddings, and publishes a version atomically. SHA-256 detects duplicate uploads per workspace and owner.
- Search authorized current versions using pgvector and BM25, reciprocal-rank fusion and an optional local cross-encoder. Answers stream with document and chunk IDs, versions and indexing timestamps.
- Direct single-subject definition questions are checked against retrieved passages, and unsupported subjects are declined. A local NLI model compares a bounded sample of retrieved passages for potential disagreement and optionally assesses cited sentences after generation. It is a heuristic and can be wrong; inspect the source passages.
- LangChain provides Ollama chat and embeddings. The assistant can continue once after reaching the model output limit, and supports stopping generation.
- Zustand holds shared workspace selection; TanStack Query manages server data and mutations.

## Getting started

You need Node.js 20+, npm, a Supabase project, and [Ollama](https://ollama.com/download). Initial dependency, model and OCR data downloads require network access.

1. Install dependencies with `npm ci`.
2. Back up an existing database and review the SQL before applying migrations **001, 003, 004, 005, 006, 007, 008, 009 and 010**, in that order, in the Supabase SQL editor. Migration 002 is optional earlier workspace groundwork; 006 also creates the needed tables when 002 has not been applied. Migration 009 adds document taxonomy and privacy-limited question analytics; existing versions start as Other until reprocessed. Migration 006 assigns existing documents to their owners' earliest workspaces and adds existing grant recipients as members without granting additional document access. Migrations have not been applied to your project automatically.
3. Enable Supabase email/password authentication. Configure the Site URL and allow your deployed `/auth/callback` and `/invite` redirect URLs, including the invitation query string, in Supabase Auth. For local use allow `http://localhost:3000/auth/callback` and an appropriate `http://localhost:3000/invite**` redirect pattern. Configure SMTP and verify delivery for your environment.
4. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_URL`, and the server-only `SUPABASE_SERVICE_ROLE_KEY` for the trusted ingestion worker. Never expose the service-role key to the browser or commit environment files. Use an HTTPS `APP_URL` outside localhost.
5. Start Ollama if it is not already running, then run `ollama pull all-minilm` and `ollama pull qwen2.5:1.5b`. If port 11434 is occupied, check whether Ollama is already running.
6. Run `npm run worker:ingest` in a separate, persistent trusted process, and `npm run dev` in another terminal. The worker requires Supabase and Ollama access and loads `.env.local`; `npm run worker:ingest -- --once` processes at most one job for diagnostics. Run the worker continuously for normal operation.
7. Visit `http://localhost:3000`, create an account and sign in. Upload a file and wait until it is ready before asking questions. In Administration, invite a user; the email link must be accepted by the invited verified email account. Grant a workspace member access to a document separately using their user ID shown in Administration.

## Pipeline

```text
Upload → private temporary storage + queued job → worker → extraction → overlapping chunks
       → all-minilm embeddings → staged rows → atomic publication to Postgres / pgvector
Question → workspace + document ACL → BM25 + vector search → rank fusion → optional reranker
         → evidence recheck → streamed Qwen answer → optional citation assessment
```

The worker retries transient failures with leased jobs. A previous published version stays searchable while an update is processed; failed jobs are visible in the document list. Temporary originals are deleted after terminal jobs are cleaned up. Interrupted uploads with an uncertain enqueue result can leave orphaned storage objects; operators should review and clean them safely. A document cannot be deleted through the app while its job or original-file cleanup is pending.

| Configuration                                                  | Purpose                                                                                                                                                                                                                                           |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`    | Supabase endpoint and public key; RLS enforces user permissions.                                                                                                                                                                                  |
| `SUPABASE_SERVICE_ROLE_KEY`                                    | Server-only credential for the trusted worker; bypasses RLS.                                                                                                                                                                                      |
| `APP_URL`                                                      | Public application origin for invitation links. Use an HTTPS origin in production.                                                                                                                                                                |
| `SITE_URL`                                                     | Public origin for canonical URLs, sitemap and social previews; defaults to `https://context.webannotates.com`. Set it before building a self-hosted deployment. Social platforms cannot fetch localhost or hosts with invalid HTTPS certificates. |
| `OLLAMA_HOST`                                                  | Ollama endpoint; defaults to `http://127.0.0.1:11434`.                                                                                                                                                                                            |
| `OLLAMA_EMBEDDING_MODEL`, `OLLAMA_CHAT_MODEL`                  | Defaults: `all-minilm` and `qwen2.5:1.5b`.                                                                                                                                                                                                        |
| `RERANK_ENABLED`, `RERANK_MODEL`                               | Optional local cross-encoder; defaults to `Xenova/ms-marco-MiniLM-L-6-v2`.                                                                                                                                                                        |
| `CITATION_VERIFICATION_ENABLED`, `CITATION_VERIFICATION_MODEL` | Optional local NLI heuristic; defaults to `Xenova/nli-deberta-v3-xsmall`.                                                                                                                                                                         |

The quantized reranker and NLI model download weights from Hugging Face on first use (approximately 23 MB and 87 MB respectively). Inference runs locally on the server; Ollama may be hosted separately. Changing the embedding model requires a compatible 384-dimensional model and reindexing existing documents; changing dimensions also requires a schema and index migration. Protect any remote inference endpoint because it receives document text.

## Formats and limits

Text, Markdown, CSV, JSON, DOCX, text PDFs, XLS/XLSX and PNG/JPEG/WEBP are supported, up to 10 MB. Image processing extracts English text via OCR; scanned PDFs need separate OCR. Tables become text, not relational records. Audio, video, and general image understanding are not supported. Chunk overlap does not guarantee preservation of context. The spreadsheet parser is installed from the official SheetJS distribution. Continue to scan dependencies and isolate parsing of untrusted uploads.

Questions are normalized to remove control and bidirectional formatting characters, and retrieved excerpts are encoded as untrusted JSON. These measures reduce some injection risks but cannot make prompt injection or off-topic answers impossible. The direct-subject check is conservative and can also miss relevant synonyms. Source upload time is not the effective date of a fact. The model is instructed to surface and cite conflicting evidence, but can miss contradictions or make unsupported claims. Citation assessments are fallible and run after streamed text is shown. BM25 uses English tokenization and computes statistics over accessible chunks; evaluate its performance and quality on your data. Evidence is checked again before inference, but access can change after the final check and already-streamed text cannot be recalled.

## Social previews

The landing page provides a 1200 × 630 Open Graph image, a 1200 × 600 X/Twitter card, and a square fallback in `public/images/social`. Most platforms choose their own crop or one of the Open Graph images; a site cannot force every platform to use a particular size. After deployment, make sure `SITE_URL` points to a publicly reachable HTTPS host with a valid certificate and that both the HTML and image URLs return 200 to external crawlers without authentication or bot challenges. Use [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) and [Meta Sharing Debugger](https://developers.facebook.com/tools/debug/) to inspect and refresh cached previews. Platforms may cache previous shares; a fresh share may be needed after a rescrape.

## Optional LangSmith tracing

LangSmith is disabled by default. To use it, create a LangSmith project and set `CONTEXT_LANGSMITH_ENABLED=true`, `LANGSMITH_API_KEY`, and optionally `LANGSMITH_PROJECT` and `LANGSMITH_ENDPOINT` in the server and worker environments. Restart both processes. Traces appear in the selected LangSmith project; this integration sends fixed operation names, timing, and a generic error status, without questions, answers, document text, user IDs, exception details, or runtime metadata. Tracing is best effort and failures do not stop chat. Short-lived/serverless processes may end before delivery. A real account and key are required; the project has not sent a live trace to your account automatically.

LangChain's automatic tracing is disabled by the application to avoid sending raw model inputs and outputs. Do not enable another automatic tracer without reviewing its data collection. To troubleshoot trace delivery, see [LangSmith custom instrumentation](https://docs.langchain.com/langsmith/annotate-code) and [data masking](https://docs.langchain.com/langsmith/mask-inputs-outputs). LangSmith is optional; local inference and local OpenTelemetry remain independent of it.

## Local observability

Start the free local stack with `docker compose -f compose.observability.yml up -d`. Set `OTEL_ENABLED=true` and `OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318` in the environment of both the Next.js server and the worker, then restart them. Grafana is at `http://127.0.0.1:3002` (user `admin`, default password `local-only-change-me`; set `GRAFANA_ADMIN_PASSWORD` before first startup). Prometheus is at `http://127.0.0.1:9090`. Open **Context Studio → Context Studio operations** for the provisioned dashboard or Explore → Tempo for traces. To test export, run `OTEL_ENABLED=true node --import tsx scripts/verify-observability.ts`. Stop containers with `docker compose -f compose.observability.yml down`; named volumes retain their data. The local-only Tempo container runs as root to write its volume: replace this setup with hardened identities, secrets, transport security, retention, access controls and an alert delivery service for deployment. Prometheus exposes a local alert rule but does not send notifications by itself.

Telemetry is opt-in and exports fixed operation/outcome attributes and durations, not user IDs, question text, document text, credentials or exception messages. Chat retrieval timing ends when the response stream is created; a separate answer-generation operation measures streaming duration. Ingestion records worker attempts. Unavailable conflict checks are operation errors. Traces and metrics have seven-day local retention. This is a local testing baseline, not complete production observability.

## Taxonomy and analytics

A deterministic English keyword taxonomy labels up to the first 50,000 characters of each newly ingested version. A document may have multiple categories and unknowns are labeled Other. Admins see question-category and retrieval-outcome totals for the last 30 days; only document categories visible under their own document permissions are counted. Raw questions and answers are not saved by these analytics. Events are deleted after 90 days when the worker is running; the classifier and client-callable event endpoint are approximate and not suitable for billing or tamper-proof auditing. Earlier documents remain Other until reprocessed.

The conflict check compares at most 20 selected sentence pairs, in both directions, using local NLI. High-confidence candidates are passed to the assistant as unverified hints; it is instructed to discuss a disagreement only when it is relevant and supported by the excerpts. These checks can be missing, time out, or cover only part of the retrieved evidence; their diagnostic results are kept out of the chat interface. No method here can guarantee discovery of every conflict: retrieval, segmentation, model errors, time or scope can hide disagreements. A negative result is not proof of agreement.

Before deployment, validate all migrations, RLS, storage policies and invitation delivery against a disposable real Supabase project. Also address rate limiting, file scanning, resource limits, prompt-injection resistance, operational recovery, security review, and production observability. The app is not a substitute for those checks.

## Development

```bash
npm run typecheck
npm test
npm run format:check
npm run build
```

Run a build alongside a development server with `NEXT_BUILD_DIR=.next-build npm run build`. The code is organized under `src/app`, `src/components`, `src/lib`, `src/constants`, `src/helpers`, `src/schemas`, `src/types`, `src/store`, and `src/styles`. Zod schemas are grouped by domain in `src/schemas`, with validation performed at the relevant request, worker, or retrieval boundary. Shared types are grouped by domain in `src/types`; types derived from a schema use Zod inference. See [LEARN.md](LEARN.md), [architecture](docs/architecture.md), and [capability inventory](docs/rag-status.md).

## License

[MIT](LICENSE). Third-party dependencies and models have separate licenses.
