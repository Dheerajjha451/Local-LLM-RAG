/** A small, deterministic taxonomy for conversation reporting.
 * Categories describe the question, not whether the answer was correct.
 */
export const TOPIC_LABELS = {
  account: 'Account and access',
  billing: 'Billing and payments',
  support: 'Support and troubleshooting',
  policy: 'Policies and procedures',
  product: 'Product and features',
  other: 'Other',
} as const;

export type QuestionTopic = keyof typeof TOPIC_LABELS;

export function classifyQuestion(question: string): QuestionTopic {
  const text = question.toLowerCase();
  if (/\b(login|log in|sign in|password|account|access|permission|invite)\b/.test(text))
    return 'account';
  if (/\b(invoice|billing|payment|price|cost|refund|subscription)\b/.test(text)) return 'billing';
  if (/\b(error|issue|problem|broken|troubleshoot|support|fail(?:ed|ure)?)\b/.test(text))
    return 'support';
  if (/\b(policy|procedure|compliance|terms|guideline|rules?)\b/.test(text)) return 'policy';
  if (/\b(products?|features?|services?|integrations?|functionality)\b/.test(text))
    return 'product';
  return 'other';
}
