# Context Studio

Context Studio is a document question-answering workspace built with Next.js, Supabase, pgvector and local models. It combines semantic and BM25 search, applies workspace and document permissions, and streams answers with source passages. The public `/simulation` illustrates the pipeline without accessing a database or model.

## Features

- Workspace creators are administrators; admins can invite people by email and manage membership. Workspace membership does not automatically grant access to every document.
- Upload or update documents through a durable ingestion queue. A worker extracts text, creates overlapping chunks and embeddings, and publishes a version atomically. SHA-256 detects duplicate uploads per workspace and owner.
- Search authorized current versions using pgvector and BM25, reciprocal-rank fusion and an optional local cross-encoder. Answers stream with document and chunk IDs, versions and indexing timestamps.
- An optional local NLI model assesses cited sentences after generation. It is a heuristic and can be wrong; inspect the source passages.
- Zustand holds shared workspace selection; TanStack Query manages server data and mutations.

## Getting started

You need Node.js 20+, npm, a Supabase project, and [Ollama](https://ollama.com/download). Initial dependency, model and OCR data downloads require network access.

1. Install dependencies with `npm ci`.
2. Back up an existing database and review the SQL before applying migrations **001, 003, 004, 005, 006, 007 and 008**, in that order, in the Supabase SQL editor. Migration 002 is optional earlier workspace groundwork; 006 also creates the needed tables when 002 has not been applied. Migration 006 assigns existing documents to their owners' earliest workspaces and adds existing grant recipients as members without granting additional document access. Migrations have not been applied to your project automatically.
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

| Configuration                                                  | Purpose                                                                    |
| -------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`    | Supabase endpoint and public key; RLS enforces user permissions.           |
| `SUPABASE_SERVICE_ROLE_KEY`                                    | Server-only credential for the trusted worker; bypasses RLS.               |
| `APP_URL`                                                      | Public application origin for invitation links.                            |
| `OLLAMA_HOST`                                                  | Ollama endpoint; defaults to `http://127.0.0.1:11434`.                     |
| `OLLAMA_EMBEDDING_MODEL`, `OLLAMA_CHAT_MODEL`                  | Defaults: `all-minilm` and `qwen2.5:1.5b`.                                 |
| `RERANK_ENABLED`, `RERANK_MODEL`                               | Optional local cross-encoder; defaults to `Xenova/ms-marco-MiniLM-L-6-v2`. |
| `CITATION_VERIFICATION_ENABLED`, `CITATION_VERIFICATION_MODEL` | Optional local NLI heuristic; defaults to `Xenova/nli-deberta-v3-xsmall`.  |

The quantized reranker and NLI model download weights from Hugging Face on first use (approximately 23 MB and 87 MB respectively). Inference runs locally on the server; Ollama may be hosted separately. Changing the embedding model requires a compatible 384-dimensional model and reindexing existing documents; changing dimensions also requires a schema and index migration. Protect any remote inference endpoint because it receives document text.

## Formats and limits

Text, Markdown, CSV, JSON, DOCX, text PDFs, XLS/XLSX and PNG/JPEG/WEBP are supported, up to 10 MB. Image processing extracts English text via OCR; scanned PDFs need separate OCR. Tables become text, not relational records. Audio, video, and general image understanding are not supported. Chunk overlap does not guarantee preservation of context.

Source upload time is not the effective date of a fact. The model is instructed to surface and cite conflicting evidence, but can miss contradictions or make unsupported claims. Citation assessments are fallible and run after streamed text is shown. BM25 uses English tokenization and computes statistics over accessible chunks; evaluate its performance and quality on your data. Evidence is checked again before inference, but access can change after the final check and already-streamed text cannot be recalled.

Before deployment, validate all migrations, RLS, storage policies and invitation delivery against a disposable real Supabase project. Also address rate limiting, file scanning, resource limits, prompt-injection resistance, operational recovery, security review, and production observability. The app is not a substitute for those checks.

## Development

```bash
npm run typecheck
npm test
npm run format:check
npm run build
```

Run a build alongside a development server with `NEXT_BUILD_DIR=.next-build npm run build`. The code is organized under `src/app`, `src/components`, `src/lib`, `src/constants`, `src/helpers`, `src/store`, and `src/styles`. See [LEARN.md](LEARN.md), [architecture](docs/architecture.md), and [capability inventory](docs/rag-status.md).

## License

[MIT](LICENSE). Third-party dependencies and models have separate licenses.
