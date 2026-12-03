import MiniSearch from 'minisearch';
import { chunkText } from '@/lib/rag/chunk';

export type LabDocument = {
  id: string;
  name: string;
  text: string;
  shared: boolean;
  phase: number;
};
export type LabChunk = { id: string; documentId: string; name: string; content: string };

export function documentChunks(document: LabDocument): LabChunk[] {
  return chunkText(document.text).map((content, index) => ({
    id: `${document.id}-chunk-${index + 1}`,
    documentId: document.id,
    name: document.name,
    content,
  }));
}

/** Browser-only lexical retrieval. Apply illustrative permissions before indexing. */
export function searchSimulation(documents: LabDocument[], query: string, viewer: string) {
  const chunks = documents
    .filter((doc) => doc.phase === 2 && (viewer === 'owner' || doc.shared))
    .flatMap(documentChunks);
  const index = new MiniSearch<LabChunk>({
    fields: ['content'],
    storeFields: ['content', 'documentId', 'name'],
  });
  index.addAll(chunks);
  return index
    .search(query.trim(), { prefix: true })
    .slice(0, 3)
    .map((hit) => ({
      id: String(hit.id),
      score: hit.score,
      content: String(hit.content),
      documentId: String(hit.documentId),
      name: String(hit.name),
    }));
}
