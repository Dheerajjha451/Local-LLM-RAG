import { Check, FileText, LockKeyhole, Trash2, UploadCloud } from 'lucide-react';
import { Badge } from '@/components/atoms/badge';
import { formatDocumentDateTime } from '@/helpers/format-document-date';
import type { Document } from '@/types';

export function DocumentRows({
  documents,
  userId,
  onShare,
  onDelete,
  onUpdate,
  updating = false,
}: {
  documents: Document[];
  userId?: string;
  onShare: (document: Document) => void;
  onDelete: (document: Document) => void;
  onUpdate: (document: Document) => void;
  updating?: boolean;
}) {
  return (
    <div className="source-list">
      {documents.map((document) => (
        <div className="source-row" key={document.id}>
          <div className="file-icon">
            <FileText size={18} />
          </div>
          <div className="source-name">
            <b>{document.name}</b>
            <small>
              {document.chunk_count} chunks · v{document.current_version} · Indexed{' '}
              {formatDocumentDateTime(document.updated_at)}
              {document.owner_id !== userId ? ' · Shared with you' : ''}
            </small>
            {document.ingestion?.status === 'queued' && (
              <small>Waiting for ingestion worker…</small>
            )}
            {document.ingestion?.status === 'processing' && <small>Processing new content…</small>}
            {document.ingestion?.status === 'failed' && (
              <small className="error">{document.ingestion.error || 'Ingestion failed.'}</small>
            )}
            {document.error && <small className="error">{document.error}</small>}
          </div>
          <Badge
            tone={
              document.status === 'ready'
                ? 'success'
                : document.status === 'failed'
                  ? 'danger'
                  : 'warning'
            }
          >
            {document.status === 'ready' && <Check size={12} />} {document.status}
          </Badge>
          {document.owner_id === userId && (
            <>
              <button
                className="icon-button"
                title="Upload a new version"
                aria-label={`Upload a new version of ${document.name}`}
                disabled={updating || document.status !== 'ready'}
                onClick={() => onUpdate(document)}
              >
                <UploadCloud size={16} />
              </button>
              <button
                className="icon-button"
                title="Manage access"
                onClick={() => onShare(document)}
              >
                <LockKeyhole size={16} />
              </button>
              <button
                className="icon-button"
                title="Delete document"
                onClick={() => onDelete(document)}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
