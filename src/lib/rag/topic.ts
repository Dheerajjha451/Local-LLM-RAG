/** A small, deterministic taxonomy for conversation reporting.
 * Categories describe the question, not whether the answer was correct.
 */
export const TOPIC_LABELS = {
  account: 'Account and access',
  billing: 'Billing and payments',
  support: 'Support and troubleshooting',
  policy: 'Policies and procedures',
  product: 'Product and features',
  career: 'Career and experience',
  education: 'Education',
  healthcare: 'Healthcare',
  engineering: 'Engineering and technology',
  other: 'Other',
} as const;

export type QuestionTopic = keyof typeof TOPIC_LABELS;

export function classifyQuestion(question: string): QuestionTopic {
  const text = question.toLowerCase();
  if (
    /\b(college|university|school|degree|graduat(?:e|ed|ion)|education|stud(?:y|ied))\b/.test(text)
  )
    return 'education';
  if (/\b(experience|career|employment|resume|years? of work|job history)\b/.test(text))
    return 'career';
  if (
    /\b(patient|medical|clinical|hospital|tumou?r|mri|diagnos(?:is|tic)|telemedicine)\b/.test(text)
  )
    return 'healthcare';
  if (/\b(engineering|software|programming|developer|framework|technolog(?:y|ies))\b/.test(text))
    return 'engineering';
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

/** Conservative, multi-label rules. Unknown content is explicitly left unclassified. */
export function classifyDocument(text: string): QuestionTopic[] {
  const sample = text.slice(0, 50000).toLowerCase();
  const rules: [QuestionTopic, RegExp][] = [
    ['account', /\b(login|log in|sign in|password|account|access|permission|invite)\b/],
    ['billing', /\b(invoice|billing|payment|price|cost|refund|subscription)\b/],
    ['support', /\b(error|issue|problem|broken|troubleshoot|support|fail(?:ed|ure)?)\b/],
    ['policy', /\b(policy|procedure|compliance|terms|guideline|rules?)\b/],
    ['product', /\b(products?|features?|services?|integrations?|functionality)\b/],
    ['career', /\b(experience|career|employment|resume|years? of work|job history)\b/],
    [
      'education',
      /\b(college|university|school|degree|graduat(?:e|ed|ion)|education|stud(?:y|ied))\b/,
    ],
    [
      'healthcare',
      /\b(patient|medical|clinical|hospital|tumou?r|mri|diagnos(?:is|tic)|telemedicine)\b/,
    ],
    [
      'engineering',
      /\b(engineering|software|programming|developer|framework|technolog(?:y|ies))\b/,
    ],
  ];
  const topics = rules.filter(([, pattern]) => pattern.test(sample)).map(([topic]) => topic);
  return topics.length ? topics : ['other'];
}
