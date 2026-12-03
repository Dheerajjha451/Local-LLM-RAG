export type Document = {
  id: string;
  name: string;
  status: 'processing' | 'ready' | 'failed';
  error: string | null;
  chunk_count: number;
  created_at: string;
  owner_id: string;
};
export type Source = {
  id: string;
  document_id: string;
  name: string;
  content: string;
  similarity: number;
};
export type ChatResponse = { answer: string; sources: Source[] };
