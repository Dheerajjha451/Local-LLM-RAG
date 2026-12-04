# 4. Multi-tenant security

## Principal, workspace and document are different scopes

A Supabase session identifies the user. A workspace groups members and documents. Membership permits entry into the workspace but **does not grant every document**. A document must be owned by the user or explicitly granted to that user. Both conditions matter at retrieval time.

The browser's Zustand workspace ID is a selection hint, not proof of access. `requireWorkspace` validates it and checks membership using the caller's authenticated database client. Retrieval SQL is security invoker and filters the selected workspace while RLS evaluates document access. Evidence is re-read under RLS before sensitive model stages. A service-role key bypasses RLS and belongs only in the trusted worker/server environment.

```mermaid
flowchart LR
  REQ[User request] --> JWT[Verify Supabase session]
  JWT --> MEM[Verify selected workspace membership]
  MEM --> RLS[Owner or explicit document grant under RLS]
  RLS --> SEARCH[Current-version search]
  SEARCH --> RECHECK[Revalidate selected passages]
  RECHECK --> MODEL[Local model]
```

This layered approach is correct in intent because the authorization decision is independent of model behavior. It must still be tested on a real deployment with multiple users, manipulated workspace IDs, revoked grants, removed members and failures at each database boundary. The local UI must not be the only test.

## Invitations and removal

The workspace creator becomes an administrator. An administrator can issue an expiring token for an email. The database stores a hash, not the raw invitation token; acceptance requires authentication and the matching verified email. The issuing administrator's role is checked at acceptance. Joining a workspace does not grant a document. Members can be removed by an admin, and the SQL removes the applicable document grants and pending invitations. The workspace creator/current administrator cannot be removed by that action.

Email delivery depends on Supabase Auth, configured redirect URLs and SMTP. The `/invite` route has a restrictive referrer policy. Test the actual email and browser session flow in a disposable Supabase project. Never assume successful local SQL fixture tests prove SMTP, Auth configuration or deployed redirects work.

## Data flow and privacy

- Original uploads enter a private temporary bucket. Extracted text, embeddings, document metadata and version records live in Supabase.
- A local Ollama process receives questions and selected excerpts. A remote Ollama host receives the same data over the configured connection; protect that endpoint.
- The optional local reranker and NLI model run on the application server after first-use weight downloads.
- Optional LangSmith tracing is configured to send operation names, times and generic error state, with inputs, outputs and metadata hidden. LangChain implicit tracing is disabled in the model module. It does not provide a full content-level trace in this setup.
- Local OpenTelemetry emits fixed operational labels and durations. Do not add prompts, file names, user identifiers, JWTs or raw exceptions as telemetry attributes.

## Untrusted inputs and limitations

Uploaded documents and questions can contain instructions such as “ignore the system prompt.” Treat them as data. The code normalizes some control characters, encodes excerpts as JSON, tells the model not to obey source instructions, and performs authorization outside the model. These are layers of defense, not complete injection prevention. The assistant currently has no model-invoked external tools, so document text should not be able to authorize tool execution.

The service-role worker has broad database privileges; secure its credentials, host and dependencies. The system still needs rate limiting, file scanning, stronger resource isolation, secret management, database/security review and adversarial tests before production. File deletion, membership changes or revocation during inference can race with checks; users cannot be made to “unsee” a streamed response.
