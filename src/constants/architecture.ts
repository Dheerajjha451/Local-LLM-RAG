import { CheckCircle2, Database, FileText, LockKeyhole, Search, Sparkles } from 'lucide-react';

export const stages = [
  {
    icon: FileText,
    name: '1. Extract',
    detail:
      'PDF, DOCX, TXT, Markdown, CSV, JSON, XLS/XLSX, and image OCR are normalized into text. Spreadsheet sheets are labeled before indexing.',
  },
  {
    icon: Database,
    name: '2. Index',
    detail:
      'Text is split into 420-character overlapping chunks. Ollama all-minilm creates a 384-dimensional vector for every chunk.',
  },
  {
    icon: LockKeyhole,
    name: '3. Protect',
    detail:
      'Supabase checks workspace membership and Postgres RLS permits the owner or an explicit document grant before a chunk can be read.',
  },
  {
    icon: Search,
    name: '4. Retrieve',
    detail:
      'The question is embedded with the same model. Vector and BM25 searches retrieve accessible passages; rank fusion and a local cross-encoder select up to five.',
  },
  {
    icon: Sparkles,
    name: '5. Answer',
    detail:
      'Qwen streams an answer from retrieved passages. An optional local model assesses cited sentences; users can inspect source IDs, versions, and timestamps.',
  },
];
