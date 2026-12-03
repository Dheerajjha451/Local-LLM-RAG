import { Client } from 'langsmith';

type Operation = 'chat_retrieval' | 'conflict_check' | 'ingestion' | 'answer_generation';
type Outcome = 'success' | 'error' | 'rejected' | 'cancelled';
type TraceClient = Pick<Client, 'createRun'>;
let client: Client | undefined;

function getClient() {
  if (process.env.CONTEXT_LANGSMITH_ENABLED !== 'true' || !process.env.LANGSMITH_API_KEY)
    return undefined;
  if (!client)
    client = new Client({
      apiKey: process.env.LANGSMITH_API_KEY,
      ...(process.env.LANGSMITH_ENDPOINT ? { apiUrl: process.env.LANGSMITH_ENDPOINT } : {}),
      tracingMode: 'langsmith',
      hideInputs: true,
      hideOutputs: true,
      hideMetadata: true,
      omitTracedRuntimeInfo: true,
      autoBatchTracing: false,
      timeout_ms: 2000,
      callerOptions: { maxRetries: 0, maxConcurrency: 4 },
    });
  return client;
}

/** No user text, document content, identifiers, metadata or exception details leave the app. */
export async function submitSafeTrace(
  operation: Operation,
  outcome: Outcome,
  start: number,
  traceClient: TraceClient,
  project = 'context-studio',
) {
  await traceClient.createRun({
    name: operation,
    run_type: operation === 'answer_generation' ? 'llm' : 'chain',
    inputs: {},
    outputs: {},
    project_name: project,
    start_time: start,
    end_time: Date.now(),
    ...(outcome === 'error' ? { error: 'Operation failed' } : {}),
  });
}
export function recordLangSmith(operation: Operation, outcome: Outcome, start: number) {
  let selected: Client | undefined;
  try {
    selected = getClient();
  } catch {
    console.warn('LangSmith tracing is unavailable.');
    return;
  }
  if (!selected) return;
  // Tracing is best-effort and must not delay or change the assistant's response.
  void submitSafeTrace(
    operation,
    outcome,
    start,
    selected,
    process.env.LANGSMITH_PROJECT || 'context-studio',
  ).catch(() => {
    console.warn('LangSmith trace could not be delivered.');
  });
}
