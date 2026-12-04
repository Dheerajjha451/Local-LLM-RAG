import type { Source } from './document';
import type { CitationReport } from './rag';

export type ChatResponse = { answer: string; sources: Source[] };

export type ChatTurn = {
  id: string;
  question: string;
  response?: ChatResponse;
  error?: string;
  complete?: boolean;
};

export type ChatStreamEvent =
  | {
      type: 'sources';
      sources: Source[];
      ranking?: 'applied' | 'disabled' | 'fallback' | 'not-needed';
    }
  | { type: 'delta'; text: string }
  | { type: 'citation-checking' }
  | { type: 'citation-check'; report: CitationReport }
  | { type: 'error'; message: string }
  | { type: 'done' };
