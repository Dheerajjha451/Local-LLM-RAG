# Context Studio: architecture and engineering notes

These notes explain the project as implemented in this repository: the sequence of operations, the reasons behind the design, its security boundaries, and the evidence still needed before production. They are a learning guide, not a claim that a small model or an automated check guarantees correctness.

1. [System overview and code map](01-system-overview.md)
2. [Document ingestion and versioning](02-ingestion.md)
3. [Retrieval, ranking and answer generation](03-retrieval-and-answers.md)
4. [Workspace security and data isolation](04-security.md)
5. [Models, monitoring and analytics](05-models-and-observability.md)
6. [Evaluation, failure cases and next steps](06-evaluation-and-operations.md)
7. [LinkedIn post draft](linkedin-post.md)

For installation and the current configuration reference, use the repository [README](../../README.md). The [simulation](http://localhost:3000/simulation) illustrates the pipeline in the browser; it does not call the live database or models. The [capability inventory](../../docs/rag-status.md) tracks limitations.
