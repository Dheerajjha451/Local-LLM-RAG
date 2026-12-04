# 1. System overview

## What the application does

Context Studio lets a signed-in member upload permitted documents and ask questions about document passages they can access. The intended answer should be grounded in those passages and include citations. It uses Supabase authentication and PostgreSQL row-level security (RLS), a background ingestion worker, pgvector and PostgreSQL full-text search, local Ollama models through LangChain, and a Next.js interface.

There are two paths with different jobs: **ingestion** turns a file into searchable, versioned passages; **question answering** finds authorized passages and uses them to answer. They meet at the database. An additional public simulator teaches the flow using local sample data; it does not exercise the live security boundary.

```mermaid
flowchart TB
  U[Workspace member] --> UP[Upload / update]
  UP --> API[Authenticated document API]
  API --> OBJ[Private staging storage]
  API --> JOB[Queued ingestion job]
  OBJ --> W[Worker with renewable lease]
  JOB --> W
  W --> X[Extract, normalize and chunk]
  X --> EMB[all-minilm embedding via LangChain / Ollama]
  EMB --> ST[Stage version rows]
  ST --> PUB[Atomic publication]
  PUB --> DB[(Supabase Postgres + pgvector)]
  U --> Q[Ask a question]
  Q --> AUTH[Membership + document RLS]
  AUTH --> HY[BM25 + semantic search]
  DB --> HY
  HY --> R[Rank fusion + optional reranker]
  R --> CHECK[Revalidate evidence + check possible conflicts]
  CHECK --> LLM[Qwen response stream]
  LLM --> UI[Answer and retrieved passage cards]
```

## Why these boundaries matter

- A queue separates a long-running PDF, OCR or embedding task from the HTTP upload. A lease and a transactional publication step reduce partial-index failures; they do not eliminate the need for worker monitoring and operations.
- Supabase Auth identifies the caller; RLS restricts the rows available to retrieval. A model prompt is not an authorization mechanism.
- pgvector retrieves conceptually similar text; English BM25 helps with exact vocabulary. Their ranks are fused before an optional cross-encoder refines the order.
- The generator receives a small set of excerpts, not the entire corpus. Source cards expose the original text and IDs for review; model-written citations still need checking.
- Ollama and local Transformers.js inference avoid a required hosted inference API. A remotely hosted Ollama server would still receive the text sent to it.

## Repository map

| Area           | Entry points and responsibility                                                                                                          |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Pages and APIs | `src/app`: landing, sign-in, dashboard, simulation and route handlers.                                                                   |
| User interface | `src/components`: atoms, molecules, organisms and UI primitives; `src/styles` holds CSS.                                                 |
| Client state   | `src/store`: Zustand for UI/workspace selection; TanStack Query for server requests and cache invalidation.                              |
| Data access    | `src/lib/supabase`: user-session clients and workspace validation.                                                                       |
| Ingestion      | `src/app/api/documents/route.ts`, `scripts/ingestion-worker.ts`, `src/lib/ingestion`, and `src/lib/rag/extract.ts`/`chunk.ts`.           |
| Answering      | `src/app/api/chat/route.ts` and `src/lib/rag`: search, fusion, reranking, evidence checks, conflict and citation heuristics, generation. |
| Database       | `supabase/migrations`: schema, versions, search, workspace policies, invitations, queue and taxonomy.                                    |
| Monitoring     | `src/lib/observability`, `compose.observability.yml`, and `observability/`.                                                              |
| Verification   | `tests/`, including a disposable-database RLS fixture, and `scripts/evaluate-retrieval.ts`.                                              |

## A typical request

1. A user signs in and selects a workspace. The selected ID is a client-side choice, not an authorization claim.
2. The API checks the Supabase session and membership for that ID. The user's JWT remains in scope for database queries.
3. For an upload, the API stores a temporary private file and enqueues a version. The worker extracts, chunks, embeds and publishes it.
4. For a question, the API retrieves only current, ready, RLS-visible chunks, then revalidates the chosen evidence before model use.
5. The response streams to the interface and source cards show document/chunk IDs, version and indexing time. A bounded citation assessment can run after generation.

Correctness depends on the complete chain: a perfect generator cannot answer from a passage that extraction lost, retrieval missed, permissions excluded, or chunking split badly. The following notes treat every stage as a hypothesis to test rather than a guarantee.
