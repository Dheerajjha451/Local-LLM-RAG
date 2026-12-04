# 2. Ingestion, idempotency and versioning

## Step 1: Accept and stage a file

The document API verifies the signed-in user and workspace membership, checks the file size and filename, computes a SHA-256 hash of the original bytes, and uploads the original to a private `ingestion-staging` storage bucket. The current limit is 10 MB. An atomic database function then creates or finds the document/version and queues a job.

The hash is an **idempotency key scoped to workspace and owner**. It prevents the same person from repeatedly creating an identical initial upload in one workspace. It is not semantic deduplication: two different files that express the same facts have different hashes, and the same file can legitimately exist under a different owner or workspace. For explicit updates, a current version with the same hash is treated as a duplicate; an older upload is not automatically made current.

The original is retained temporarily so a worker can retry. Terminal jobs are cleaned up by the worker. A request whose enqueue outcome is uncertain can leave an orphaned storage object; automatic reconciliation of all such objects is not implemented. Document deletion is blocked by the app while a job or staging cleanup is pending.

## Step 2: Claim work safely

A persistent worker claims jobs using a database function and row locks with `SKIP LOCKED`. A claim has a lease token, expiry and attempt count. The worker renews its lease and checks it before important writes. After an expired lease, another worker can reclaim the job; attempts are bounded at three. Failed work receives a retry delay or becomes terminal. The worker uses a service-role credential and therefore must run only in a trusted server environment.

The lease token is a **fencing token**: staging and publication reject an old worker after a newer claim takes over. Membership and document ownership are checked again. If a worker crashes, the lease can expire and a later attempt can continue from the staged original; it does not reuse another attempt's staged rows.

## Step 3: Extract and normalize

`src/lib/rag/extract.ts` delegates extraction to file-specific libraries:

| Input                    | Current behavior                                  | Important limitation                                                |
| ------------------------ | ------------------------------------------------- | ------------------------------------------------------------------- |
| TXT, Markdown, CSV, JSON | Decode file text.                                 | JSON and CSV are indexed as text, not queried as structured data.   |
| PDF                      | Extract selectable text.                          | Scanned PDFs require separate OCR.                                  |
| DOCX                     | Mammoth extracts raw text.                        | Layout and some structural information can be lost.                 |
| XLS/XLSX                 | SheetJS converts labeled sheets to CSV-like text. | Cell relationships and formulas are not a relational query model.   |
| PNG/JPEG/WEBP            | Tesseract extracts English text.                  | It does not understand arbitrary image content; OCR quality varies. |

The worker verifies the original file hash, strips PostgreSQL-incompatible NUL characters, and classifies a bounded text sample with deterministic taxonomy rules. Categories such as career, education, healthcare and engineering can overlap. They are approximate labels, not a domain ontology or a permission boundary.

## Step 4: Chunk and embed

`chunkText` targets a maximum of **420 characters**, not tokens, with approximately **15% overlap** based on the preceding chunk length. It prefers paragraph and sentence boundaries and avoids splitting UTF-16 surrogate pairs. Conservative character sizes help the small embedding model stay within its context window, but characters and model tokens are not interchangeable. Overlap reduces some boundary losses; it cannot prevent all context loss or duplicated text.

LangChain's `OllamaEmbeddings` calls `all-minilm` with truncation disabled. The application checks that each vector contains 384 finite values. The worker processes batches of at most 16, saves staged chunks under the job and lease, and assigns topics to the pending version.

## Step 5: Publish a complete version

`finish_ingestion_job` checks the active lease, membership, document, expected count and contiguous chunk indices. In one database transaction it inserts the staged chunks, marks the version ready, updates the document's current version and removes staging rows. During an update the previous published version remains searchable until the switch succeeds. Document grants stay on the document, not on individual versions.

Versions are explicit updates to one document ID. Two separately uploaded files are not automatically recognized as revisions of the same source. Indexing time tells us when a version was published, not when its facts became effective.

## When ingestion fails

The dashboard reports queued/processing/failed state and the worker logs a safe stage category rather than document text. Check the worker, the Supabase schema and permissions, the private bucket, and Ollama. A job that has exhausted its retries can have its temporary original removed; the user must submit the file again. For a taxonomy-stage `P0001`, the code now distinguishes known exception messages, but the generic code alone is not enough to identify the cause. Migration 010 upgrades earlier taxonomy definitions; apply it only after reviewing the SQL for the target database.
