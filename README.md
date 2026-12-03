# Context Studio

Context Studio is a document question-answering workspace built with Next.js, Supabase, pgvector, and local Ollama models. It extracts text, indexes passages as vectors, and answers questions using passages the signed-in user can access. The public simulator explains the pipeline with a visual walkthrough.

## Features

- Upload supported text documents, spreadsheets, and images; process text and image OCR into searchable passages.
- Generate 384-dimensional embeddings locally with Ollama and combine pgvector cosine search with BM25 keyword ranking.
- Ask questions in a chat interface with streamed answers and inspect retrieved excerpts, document IDs, and chunk IDs.
- Authenticate with Supabase and use row-level security for private documents and explicit per-user document grants.
- Avoid repeat ingestion using a per-owner SHA-256 content hash.
- Explore a public, browser-only [simulation](#simulation) of the ingestion and retrieval flow.

## Architecture

```text
Upload → extract text → overlapping chunks → Ollama all-minilm → Postgres + pgvector
                                                                      ↓
Question → semantic + BM25 retrieval → RLS checks → rank fusion → local reranker → Ollama Qwen
```

Ollama creates embeddings; pgvector stores and compares them. The retrieval function runs with the caller's permissions. The assistant receives retrieved excerpts as context and attempts to cite them. See [the architecture notes](docs/architecture.md) and [LEARN.md](LEARN.md) for implementation details.

| Component               | Default                  | Purpose                                             |
| ----------------------- | ------------------------ | --------------------------------------------------- |
| Application             | Next.js, React           | Interface, routes, and server APIs                  |
| Data and authentication | Supabase Postgres + Auth | Document records, sign-in, and row-level security   |
| Vector search           | pgvector HNSW            | Cosine-distance search over 384-dimensional vectors |
| Embeddings              | Ollama `all-minilm`      | Convert text into vectors                           |
| Generation              | Ollama `qwen2.5:1.5b`    | Generate answers from retrieved excerpts            |

## Prerequisites

- Node.js 20 or later and npm.
- A Supabase project with email/password authentication enabled and access to its SQL editor.
- [Ollama](https://ollama.com/download) running on a machine the application can reach, with sufficient memory and storage for the models.
- Network access for the initial package and model downloads. Image OCR may download English language data on first use.

## Getting started

1. Install dependencies:

   ```bash
   npm ci
   ```

2. In Supabase, run [the initial migration](supabase/migrations/001_initial.sql) followed by [the document version migration](supabase/migrations/003_document_versions.sql), [the hybrid-search migration](supabase/migrations/004_hybrid_search.sql), and [the BM25 migration](supabase/migrations/005_bm25_search.sql) in the SQL editor. They create tables, extensions, RLS policies, version tracking, and the retrieval function. Run them once against a new project; inspect them before applying them to an existing database.
3. Configure Supabase Auth. Enable email/password sign-in. If email confirmation is enabled, set the Site URL and allow `http://localhost:3000/auth/callback` as a redirect URL for local development. Add the equivalent URL for your deployment.
4. Copy the sample configuration and fill in your Supabase project URL and anon/publishable key:

   ```bash
   cp .env.example .env.local
   ```

   `OLLAMA_HOST` defaults to `http://127.0.0.1:11434`. The other Ollama variables choose the embedding and chat models. Do not use a Supabase service-role key as the public key.

5. Start Ollama if it is not already running, and download the models:

   ```bash
   ollama serve
   ```

   In another terminal:

   ```bash
   ollama pull all-minilm
   ollama pull qwen2.5:1.5b
   npm run dev
   ```

   If port 11434 is already in use, check whether Ollama is already running instead of starting another instance.

6. Open [localhost:3000](http://localhost:3000), create an account at `/sign-up`, sign in, and open `/app`. Upload a document, wait for its status to become **ready**, and ask a question. Use the update icon on an owned document to upload a new version; the previous version stays searchable until the update completes. An owner can grant another existing Supabase user access by user UUID.

The original upload is not retained. Extracted text, metadata, and vectors are stored in Supabase. Local inference runs on the configured Ollama host, which must be reachable from the application server; a remote host receives the text sent to it. The local Transformers.js reranker downloads model weights from Hugging Face on first use (the quantized model is roughly 23 MB); document text is processed locally.

## Configuration

| Variable                        | Description                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase project URL.                                                         |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/publishable key; authorization relies on RLS.                   |
| `OLLAMA_HOST`                   | Ollama server URL, default `http://127.0.0.1:11434`.                          |
| `OLLAMA_EMBEDDING_MODEL`        | Embedding model, default `all-minilm`.                                        |
| `OLLAMA_CHAT_MODEL`             | Chat model, default `qwen2.5:1.5b`.                                           |
| `RERANK_ENABLED`                | Set to `false` to use only reciprocal-rank fusion. Default: enabled.          |
| `RERANK_MODEL`                  | Local Transformers.js cross-encoder, default `Xenova/ms-marco-MiniLM-L-6-v2`. |

Changing embedding models requires a compatible 384-dimensional model and reindexing all documents. Changing dimensions additionally requires a database schema and index migration.

## Supported input and limitations

Text, Markdown, CSV, JSON, DOCX, text-based PDFs, XLS/XLSX, and PNG/JPEG/WEBP images are supported. Spreadsheet sheets are converted to labeled CSV text; images use English OCR. Scanned PDFs require OCR before upload. Image meaning, audio, video, and arbitrary file formats are not supported. Tables are extracted as text rather than preserved as structured relational data.

Uploads are limited to 10 MB and are processed synchronously. Chunks and embeddings are batched, but large files or OCR can exceed server timeouts. Duplicate content for the same owner returns the existing document; a failed upload can be retried. If an interrupted initial upload remains in `processing`, delete it and upload it again. An interrupted version update can leave a pending version that requires administrative cleanup before retrying; the last published version remains searchable.

### Simulation

`/simulation` is public and requires no account. It uses real local chunking and browser-side lexical search for sample documents. Its vector values, database rows, access checks, and extractive response are illustrations: the simulation does not call Ollama or Supabase and does not perform vector search.

### Limitations and security

- Indexing timestamps are upload times, not dates when facts became true. Version numbers apply to explicit updates of one document; independently uploaded files are not automatically linked. The assistant is instructed to disclose retrieved conflicts and cite each claim; it may still miss or misinterpret conflicting information.
- Hybrid search combines BM25 and vector ranks using reciprocal-rank fusion; a local cross-encoder then reranks up to 10 candidates. If it fails to load within 20 seconds, the app falls back to fusion ranking and indicates this in the chat. BM25 corpus statistics are computed over all accessible current chunks on every query and need performance testing for large collections. It uses English tokenization and is not guaranteed to match every identifier or language. The fixed topic classifier is not wired to analytics. A grounded answer can still be wrong, omit relevant details, or cite incorrectly. Check the displayed passages; source cards are retrieved context, not guaranteed verification of every claim.
- Documents are private to owners unless granted to an existing user by UUID. The preliminary [workspace migration](supabase/migrations/002_workspace_foundation.sql) does **not** implement complete tenant isolation, invitations, or analytics; it is not required for the current application.
- Add a durable ingestion queue, rate limits, file scanning, OCR resource controls, monitoring, prompt-injection defenses, and a security review before a production deployment.
- A serverless host cannot run the local Ollama process itself. Host Ollama separately in an appropriate environment and secure access to it.
- Keep `.env` files and user documents out of version control. A `.gitignore` rule does not untrack files that were committed previously; review repository history and rotate exposed credentials when necessary.

## Development

```bash
npm run dev           # development server
npm run typecheck     # TypeScript
npm test              # Node test suite
npm run format:check  # check Prettier formatting
npm run format        # format supported files
npm run build         # production build
```

To build while a development server is using `.next`, run `NEXT_BUILD_DIR=.next-build npm run build`. To start that build, use `NEXT_BUILD_DIR=.next-build npm start`.

The source is organized into `src/app` routes, `src/components` atoms/molecules/organisms/UI, `src/lib` integration and RAG code, `src/constants`, `src/helpers`, `src/store`, and `src/styles`. Database SQL is in `supabase/migrations`; tests are in `tests`.

## License

[MIT](LICENSE). Third-party packages, models, and assets may have their own licenses; review them separately before redistribution or deployment.
