# 5. Models, observability and analytics

## Model responsibilities

| Role                             | Default                                    | Where it runs                            | Why it is used                                                  |
| -------------------------------- | ------------------------------------------ | ---------------------------------------- | --------------------------------------------------------------- |
| Embedding                        | Ollama `all-minilm`, 384 dimensions        | Ollama host through LangChain            | Converts passages and questions into comparable vectors.        |
| Answer and follow-up rewrite     | Ollama `qwen2.5:1.5b`                      | Ollama host through LangChain            | Rewrites follow-ups and streams a grounded answer.              |
| Reranking                        | `Xenova/ms-marco-MiniLM-L-6-v2`, quantized | Transformers.js / ONNX on the app server | Scores candidate question/passage pairs after hybrid retrieval. |
| Citation and conflict assessment | `Xenova/nli-deberta-v3-xsmall`, quantized  | Transformers.js / ONNX on the app server | Estimates entailment or contradiction for bounded text pairs.   |

`1.5b` denotes the approximate scale of the default chat model, not its memory footprint or accuracy. Quantization, context length, runtime overhead and concurrent requests affect actual RAM. The reranker and NLI weights are roughly 23 MB and 87 MB respectively and download on first use; OCR may also download language data. Check model licenses and measured resource use before deployment. A larger model may improve some tasks but does not replace retrieval, permissions or evaluation.

The embedding schema expects 384 finite values. Changing the embedding model without reindexing makes old and new vectors incomparable even when their dimensions match. A different vector dimension requires a schema and index migration as well as re-embedding.

## What to monitor

LLM monitoring should separate the pipeline into stages. Useful questions include: Are uploads waiting too long? Are jobs failing or retried? Is retrieval finding relevant evidence? Did reranking fall back? Is answer generation slow, interrupted or unsupported? Is the model receiving only authorized data?

This repository currently instruments fixed operation names: `chat_retrieval`, `conflict_check`, `answer_generation` and `ingestion`. It records operation durations and outcomes through OpenTelemetry. Retrieval timing ends when the stream is created; answer generation has a separate operation. The local Prometheus rule detects repeated operation failures. It is a starting point, not a complete view of retrieval quality or total user-perceived latency.

```mermaid
flowchart LR
  APP[Next.js app] --> OTLP[OpenTelemetry Collector]
  WORKER[Ingestion worker] --> OTLP
  OTLP --> PROM[Prometheus metrics]
  OTLP --> TEMPO[Tempo traces]
  PROM --> GRAF[Grafana dashboard]
  TEMPO --> GRAF
  APP -. optional redacted runs .-> LS[LangSmith]
  WORKER -. optional redacted runs .-> LS
```

## Local stack

Start `docker compose -f compose.observability.yml up -d`. Set `OTEL_ENABLED=true` in both the app and worker processes. Grafana is at `http://localhost:3002`; Prometheus is at `http://localhost:9090`; the OTLP HTTP receiver is at `http://localhost:4318`. Tempo is used through Grafana, not exposed as a public browser endpoint. The supplied rule has no notification delivery service. Local containers and default credentials are for testing and must be hardened for real deployment. See the README for credentials, configuration and retention.

Useful exercises in Grafana:

1. Open **Context Studio → Context Studio operations** and generate a test question or ingestion job.
2. Compare operation counts and duration trends; remember that retrieval and generation are separate.
3. Open **Explore → Tempo** to inspect available traces.
4. Check Prometheus alerts and configure a separate notification channel if you need alert delivery.

Only fixed operational labels and durations are intended for export, without prompts, documents, user IDs or exception messages. Confirm this remains true when adding new instrumentation.

## LangSmith

Optional LangSmith support uses the official SDK with inputs, outputs and metadata hidden. Enable it with `CONTEXT_LANGSMITH_ENABLED=true`, a server-side `LANGSMITH_API_KEY`, and a project name in the app and worker environments. Open the configured project in LangSmith after generating activity. The administration page shows whether configuration is present, not whether delivery succeeded.

The current integration sends independently recorded operation timing and generic failures. It does **not** send the question, answer, chunks, user ID or an end-to-end nested content trace. This protects data but limits what can be diagnosed or evaluated in LangSmith. Delivery is best effort; test it with a real key and check terminal warnings. Automatic LangChain tracing is disabled to avoid accidentally exporting source text.

## Taxonomy and administration

The worker labels each newly ingested version with keyword rules over up to the first 50,000 characters. Questions are assigned one topic such as account, career, education or other. Administration shows aggregated question categories and retrieval outcomes for the last 30 days. It does not store question or answer text in these events. Document-topic counts are limited to documents visible to the administrator under RLS. Older versions default to `other` until reprocessed.

The trusted worker attempts to delete analytics events older than 90 days. This is an actual deletion, not just a dashboard filter: deploy and operate that retention function deliberately. Categories are approximate and event recording is client-callable, so counts are not a tamper-proof audit trail or a basis for billing.
