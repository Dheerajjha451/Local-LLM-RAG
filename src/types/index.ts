export type Document = {
  id: string;
  name: string;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  chunk_count: number;
  created_at: string;
  updated_at: string;
  current_version: number;
  owner_id: string;
  ingestion?: { status: 'queued' | 'processing' | 'ready' | 'failed'; error: string | null } | null;
};
export type Source = {
  id: string;
  document_id: string;
  name: string;
  content: string;
  similarity: number;
  version: number;
  updated_at: string;
};
export type ChatResponse = { answer: string; sources: Source[] };
