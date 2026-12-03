import { FileText, Search, ShieldCheck, Database, Layers3, MessageSquareText } from 'lucide-react';

export const features = [
  {
    icon: FileText,
    title: 'Bring your files',
    text: 'PDFs, documents, spreadsheets, CSV, JSON, and image text.',
  },
  {
    icon: Search,
    title: 'Find the right passage',
    text: 'Semantic search finds relevant passages across the documents you can access.',
  },
  {
    icon: ShieldCheck,
    title: 'Keep access explicit',
    text: 'Supabase row-level security keeps each source private until shared.',
  },
];
export const stages = [
  { icon: FileText, title: 'Upload', text: 'Extract text and tables' },
  { icon: Layers3, title: 'Index', text: 'Chunk and embed locally' },
  { icon: Search, title: 'Retrieve', text: 'Search permitted sources' },
  { icon: MessageSquareText, title: 'Answer', text: 'Inspect passages and citations' },
];
