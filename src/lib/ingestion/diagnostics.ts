export type IngestionStage =
  'lease' | 'download' | 'extract' | 'chunk' | 'embed' | 'stage' | 'taxonomy' | 'publish';

/** Fixed descriptions only: provider errors may contain filenames, credentials or document text. */
export function describeIngestionFailure(stage: IngestionStage, error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' &&
          error !== null &&
          'message' in error &&
          typeof error.message === 'string'
        ? error.message
        : '';
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(error.code)
      ? ` (code ${error.code})`
      : '';
  if (stage === 'embed' && /input length exceeds the context length/i.test(message))
    return 'Embedding input exceeded the model context limit.';
  if (stage === 'embed' && /ECONNREFUSED|fetch failed|unavailable|connect/i.test(message))
    return 'The local embedding service could not be reached.';
  if (stage === 'extract' && /Unsupported or unreadable file/i.test(message))
    return 'The file is unsupported or contains no selectable text.';
  if (stage === 'download' && /File hash does not match/.test(message))
    return 'The staged upload failed its integrity check.';
  if (stage === 'download') return 'The staged upload could not be read from storage.';
  if (stage === 'lease') return 'The job lease or workspace access was lost.';
  if (stage === 'taxonomy') {
    if (message === 'Invalid taxonomy')
      return `Saving document topics failed${code}: the database rejected a topic category. Apply the latest taxonomy migration.`;
    if (message === 'Ingestion lease or workspace access lost')
      return `Saving document topics failed${code}: the job lease expired or workspace access was lost.`;
    if (message === 'Pending document version unavailable')
      return `Saving document topics failed${code}: the pending document version is unavailable.`;
    return `Saving document topics failed${code}; verify the taxonomy migration and worker permissions.`;
  }
  if (stage === 'stage' || stage === 'publish')
    return `Saving document data failed${code}; verify the database migrations and worker permissions.`;
  return `The ${stage} stage failed${code}.`;
}
