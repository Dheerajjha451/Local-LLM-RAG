import type { Source } from '@/types';

const ambiguousSubjects = new Set([
  'he',
  'she',
  'it',
  'they',
  'this',
  'that',
  'there',
  'his',
  'her',
  'their',
  'you',
  'yourself',
]);

/** A conservative check for direct single-entity definition questions, not a general relevance proof. */
export function missingDefinitionSubject(question: string, sources: Source[]): string | null {
  const match = question
    .trim()
    .match(
      /^(?:what|who)\s+(?:is|are|was|were)\s+(?:an?\s+|the\s+)?([\p{L}\p{N}][\p{L}\p{N}.+#/-]{1,39})[?.!]*$/iu,
    );
  const subject = match?.[1];
  if (!subject || ambiguousSubjects.has(subject.toLowerCase())) return null;
  const normalized = subject.toLocaleLowerCase();
  const found = sources.some((source) => source.content.toLocaleLowerCase().includes(normalized));
  return found ? null : subject;
}

/** Delimit source text as JSON; source text is still untrusted and can contain instructions. */
export function formatEvidence(sources: Source[]): string {
  return JSON.stringify(
    sources.map((source, index) => ({
      citation: `[${index + 1}]`,
      document: source.name,
      version: source.version,
      indexed_at: source.updated_at,
      excerpt: source.content,
    })),
  );
}
