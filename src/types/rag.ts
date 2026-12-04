export type ClaimCheck = {
  claim: string;
  citations: number[];
  status: 'appears-supported' | 'needs-review' | 'uncited' | 'invalid-citation' | 'not-checked';
};

export type CitationReport = {
  status: 'complete' | 'partial' | 'unavailable' | 'disabled';
  claims: ClaimCheck[];
  truncated: boolean;
};

export type NliPair = { premise: string; hypothesis: string };

export type ConflictReport = {
  status: 'possible-conflict' | 'no-conflict-detected' | 'unavailable' | 'not-enough-sources';
  pairs: { first: number; second: number; firstText: string; secondText: string }[];
  truncated: boolean;
};

export type GenerationMessage = { role: 'system' | 'user' | 'assistant'; content: string };
