# 6. Evaluation, failure cases and operations

## Evaluate stages separately

Start with representative, permission-aware examples rather than a few hand-picked happy paths. Split examples into development and held-out sets. For each question capture the expected accessible document/chunk IDs and, where appropriate, a reference answer, relevant version and an explicit no-answer expectation. Remove or anonymize sensitive material before using any external evaluation tool.

| Stage      | What to test                                                      | Example failure                                           |
| ---------- | ----------------------------------------------------------------- | --------------------------------------------------------- |
| Extraction | Format, OCR quality, headings, spreadsheet sheets.                | A scanned PDF contains no selectable text.                |
| Chunking   | Boundary-spanning facts, overlap, long inputs.                    | A title is separated from its date.                       |
| Retrieval  | Recall@K, precision@K, reciprocal rank, NDCG and hit rate.        | The correct passage ranks below the context limit.        |
| Access     | User/workspace isolation, grants, revocation and manipulated IDs. | A relevant chunk belongs to another tenant.               |
| Generation | Correctness, completeness, abstention and grouping.               | A small model merges roles or omits a responsibility.     |
| Citations  | Valid citation numbers and claim-to-source support.               | A cited source exists but does not support the statement. |
| Conflicts  | Competing claims, dates, source authority and unresolvable cases. | The newer upload is assumed to be the newer fact.         |
| Operations | Queue recovery, latency, worker outages and cancellation.         | A leased job stalls or its original is orphaned.          |

For a labeled JSON file with `id`, `relevant`, and `retrieved` chunk ID arrays, run `npm run evaluate:retrieval -- path/to/labeled-results.json 5`. Precision asks what fraction of retrieved results are relevant; recall asks what fraction of known relevant results were retrieved; reciprocal rank rewards the first relevant result; binary NDCG rewards ranking relevant results early. These metrics measure retrieval, not factual correctness, authorization or citation faithfulness. Cases with no relevant passage need a separate abstention evaluation.

## Examples to include

- A follow-up with a pronoun after a named-person question, and a follow-up that changes subject.
- A precise acronym and a paraphrase that does not share the same words.
- A question outside the accessible documents, including a direct single-subject definition.
- Two documents with conflicting values: same subject and time; different times; explicit supersession; unclear authority.
- The same role repeated across chunks, different responsibilities under that role, and genuinely different roles at the same employer.
- A citation that points to the wrong source, a missing citation, and a relevant source that the answer does not cite.
- Tenant A requesting tenant B's ID, a member without a grant, a revoked grant, and a workspace member removed during retrieval.
- A malicious instruction inside a document and inside a user question. Verify the system does not treat source instructions as authorization.
- A malformed file, an OCR-only scan, a large file, a worker crash, a lost lease, a slow model and interrupted streaming.

## Operational checks

Run `npm run typecheck`, `npm test`, `npm run format:check`, and `npm run build`. The repository also has `tests/integration/hybrid_rls.sql`, intended for a **disposable** real Supabase test project and a privileged test connection; it rolls its fixtures back. The standalone unit tests and local PostgreSQL stand-ins do not prove actual pgvector, RLS, Supabase Storage, Auth emails or browser behavior. Validate migrations and back up an existing database before changes; the recommended migration sequence is in the README.

If a job fails, identify the reported stage and safe error category. For a taxonomy `P0001`, invalid category, expired lease and unavailable pending version are different causes; inspect the specific safe message rather than guessing. Migration 010 updates older taxonomy definitions but must be applied to the intended Supabase database. Failed terminal jobs may have their staging file removed, requiring re-upload. Do not run a production database purge as a diagnostic shortcut.

## Remaining work

A production rollout still needs a real multi-tenant security review, integration and load tests, representative labeled evaluation, resource limits and file scanning, abuse/rate controls, an orphan-object reconciliation process, deployed monitoring with alert delivery, SMTP/Auth validation, and an operational recovery plan. Model and dependency licenses and ongoing vulnerability advisories need review. Neither the keyword taxonomy, natural-language inference check, nor prompt instructions prove correctness or complete conflict detection.
