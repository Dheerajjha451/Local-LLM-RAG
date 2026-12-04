# 3. Retrieval, ranking and answers

## Step 1: Validate the question and scope

The chat API authenticates the user and checks the selected workspace. Zod validates the question and at most four previous questions; the previous answer is bounded and used only as an untrusted hint for resolving follow-ups. Prompt normalization removes NUL, control and bidirectional formatting characters. Simple greetings and questions about the assistant receive a local conversational reply.

For a follow-up such as “Which college did he attend?”, the chat model may rewrite it as a standalone search question. The code rejects empty, multiline and excessively long rewrites, and searches both the rewritten and original question if they differ. This can improve recall but can also add latency or rewrite incorrectly. The prior answer is not evidence; it might itself be wrong.

## Step 2: Search two ways

The API embeds the query with the same `all-minilm` model used during ingestion. Each search runs with the caller's Supabase session, with the selected workspace passed to security-invoker SQL functions:

- **Semantic retrieval:** pgvector compares 384-dimensional vectors by cosine distance. An HNSW index supports approximate nearest-neighbor search. Semantically similar wording can match without sharing exact words, but a small embedding model can retrieve an irrelevant passage.
- **Lexical retrieval:** PostgreSQL English full-text lexemes identify candidate chunks and BM25 ranks them using term frequency, document length, corpus statistics and document frequency. This helps when a person, product, acronym or error message appears literally. English stemming and stop words can behave poorly for other languages or some identifiers.

Only current versions of ready, RLS-visible documents in the workspace are eligible. BM25 statistics are computed over the visible corpus rather than the global corpus; that supports isolation but can be expensive as data grows. The SQL's approximate vector index and RLS filtering need actual query-plan and recall testing on the deployment's data.

## Step 3: Fuse, deduplicate and rerank

`fuseSources` merges ranked lists with reciprocal-rank fusion (RRF). For each appearance of a chunk at rank _r_, it adds `1 / (k + r)`; the default rank constant is 60. This uses order rather than pretending that BM25 and cosine scores share a scale. Rewritten and original query result lists can both contribute.

The code removes identical normalized text within the same document version before reranking; it retains passages with different wording, another document ID, or another version. This avoids discarding potentially distinct evidence but does not remove every overlapping chunk or guarantee the generated answer will never repeat a role.

An optional local cross-encoder, `Xenova/ms-marco-MiniLM-L-6-v2`, scores authorized question/passage pairs and selects up to five. It downloads model weights on first use. A failed or timed-out load falls back to RRF order. Scores are not calibrated probabilities, and there is no universal relevance threshold. Relevance must be evaluated with labeled queries from the target domain.

## Step 4: Revalidate and prepare context

Before reranking and again before generation, `revalidateEvidence` reads source rows and documents using the caller's RLS, verifies IDs, content, current version and update time, and checks workspace scope. If the database cannot verify the evidence, the request fails closed. A final recheck reduces the revocation window, but access can change after it and already-sent content cannot be retracted.

Retrieved sources are serialized as JSON with numbered citations, name, version, indexing time and excerpt. They remain untrusted data. JSON encoding and control-character cleanup make boundaries clearer; neither prevents a model from following malicious natural-language instructions. For narrowly phrased single-subject definitions, the application declines when the subject is absent from retrieved passages. This is conservative and can miss synonyms; it does not cover every off-topic question.

## Step 5: Check potential disagreements

The local NLI model compares a bounded sample of sentences from retrieved sources in both directions. It considers up to three sentences per source and 20 sentence pairs, with a timeout. High-confidence candidates are filtered against the question and passed as **fallible hints**. The generator is instructed to discuss a disagreement only if it concerns the same subject, fact and time and is relevant to the question.

No conflict detector here can guarantee discovery. A relevant document may never be retrieved, a pair may fall outside the sample, and the model can make false positive or false negative judgments. Upload timestamp is not an effective date or an authority ranking. For contradictory policies, show the competing claims and citations, look for explicit effective dates or supersession, and ask for clarification if the evidence does not resolve them.

## Step 6: Stream and check citations

LangChain's `ChatOllama` runs `qwen2.5:1.5b` by default. The prompt asks it to answer from excerpts, cite factual claims, group a person's repeated role, and avoid inventing relationships. Answers arrive incrementally as newline-delimited events. If the model reports an output-length stop or leaves clearly incomplete formatting, generation can continue once; further truncation is surfaced as an error. A user can stop generation.

The source list shows retrieved passages, IDs, versions and indexing timestamps. A local sentence-level NLI check can assess a bounded number of claim/source pairs after generation; it is a diagnostic heuristic, not proof. The current interface keeps internal check details out of the chat. Streaming means text may already have been shown before that check completes, so users should inspect the evidence. The small generator can omit a citation, repeat content, or hallucinate despite its prompt.
