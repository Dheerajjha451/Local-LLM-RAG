/** Checks citation numbers only. It cannot establish whether a source supports a claim. */
export function citationWarning(answer: string, sourceCount: number): string | null {
  if (!sourceCount || !answer.trim()) return null;
  const references = [...answer.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]));
  if (!references.length)
    return 'No numbered citation was found. Check the retrieved passages below.';
  if (references.some((number) => number < 1 || number > sourceCount))
    return 'Some citation numbers do not match the retrieved sources. Check the passages below.';
  return null;
}
