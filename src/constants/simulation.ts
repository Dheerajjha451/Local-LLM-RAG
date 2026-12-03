import { FileText, Database, Bot, Layers3, LockKeyhole, Search } from 'lucide-react';

export const examples = [
  {
    name: 'Returns policy',
    kind: 'Policy',
    question: 'How long does refund processing take?',
    text: 'Customers may request a refund within 30 days of purchase. Refunds are returned to the original payment method. Items must be in their original condition.\n\nTo request a refund, contact support with the order number and reason for return. Support checks the purchase date and sends a return label when the request is approved. Keep your tracking receipt until the refund is complete.\n\nRefund processing takes five to ten business days after the returned item is inspected. Shipping fees are refunded only for damaged or incorrect items. Digital downloads cannot be returned once accessed. If an item arrives damaged, include photos in your support request so the team can arrange a replacement.',
  },
  {
    name: 'Employee handbook',
    kind: 'Handbook',
    question: 'How many days of annual leave do employees receive?',
    text: 'Employees receive 20 days of paid annual leave. Leave requests should be submitted to their manager at least two weeks before the planned absence.\n\nThe company offers flexible working hours between 8 AM and 6 PM. Employees may work remotely up to three days each week with their manager’s approval.\n\nNew employees complete an onboarding program during their first month. The program includes security training, product demonstrations, and meetings with their team. Managers conduct regular check-ins to help new hires settle in.\n\nEmployees can access learning resources through the internal training portal. Requests for external courses should include the cost and learning objectives. Managers review requests against the team development budget.\n\nFor absence due to illness, notify your manager as soon as possible. Record the absence in the leave system when you return. For extended absences, the people team can explain the documentation requirements.',
  },
  {
    name: 'Product guide',
    kind: 'Guide',
    question: 'How do I reset my password?',
    text: 'To reset your password, open Settings, select Security, and choose Reset password. A reset link will be sent to your registered email address.\n\nReset links expire after 30 minutes. Contact support if the link has expired.\n\nFor security, choose a unique password and do not share the reset link. After resetting your password, sign in on each device again. The application may ask you to verify your email address.\n\nIf you cannot access your registered email address, contact support and provide your account username. The support team will verify your identity before changing account information. Never send your password or authentication codes to support.\n\nYou can update your profile information from Settings. To review signed-in devices, open Security and select Active devices. Sign out of any device you do not recognize and reset your password immediately.',
  },
];
export const stages = [
  {
    title: 'Upload',
    icon: FileText,
    detail:
      'Choose a sample document. In the application, the server checks its size and calculates a SHA-256 hash to detect duplicates.',
  },
  {
    title: 'Extract',
    icon: FileText,
    detail:
      'A parser extracts text from the source. This sample is already plain text; PDFs, spreadsheets, and images use different parsers in the real pipeline.',
  },
  {
    title: 'Chunk',
    icon: Layers3,
    detail:
      'The same chunking function used by the application splits extracted text into overlapping passages of up to 420 characters.',
  },
  {
    title: 'Embed',
    icon: Bot,
    detail:
      'Ollama runs all-minilm on each passage and returns a 384-dimensional vector. This sandbox illustrates that operation; it does not call the model.',
  },
  {
    title: 'Store',
    icon: Database,
    detail:
      'Supabase stores each passage, its document ID, chunk ID, and vector. Row-level security controls which users can read each document.',
  },
  {
    title: 'Answer',
    icon: Search,
    detail:
      'A question is embedded and matched against accessible chunks. Qwen receives matching passages and generates an answer with source references.',
  },
];

export const pipelineDetails = [
  [
    'Upload',
    'The app hashes the file, stores it temporarily, and queues a job. The worker also assigns approximate topic labels for workspace analytics.',
  ],
  ['Extract', 'A parser extracts text from the source. This sample already contains text.'],
  [
    'Chunk',
    'The application splits text into overlapping passages, up to 420 characters with approximately 15% overlap.',
  ],
  [
    'Embed',
    'Ollama all-minilm converts each passage to a 384-dimensional embedding. pgvector stores and searches vectors; it does not generate them.',
  ],
  [
    'Store',
    'A leased worker stages chunks and vectors, then atomically publishes a document version. pgvector stores vector(384) values and an HNSW index supports cosine search.',
  ],
  [
    'Access control',
    'Supabase checks workspace membership and document ownership or an explicit grant before retrieval. Membership alone does not grant every document.',
  ],
  [
    'Retrieve',
    'The real app embeds the question and searches accessible chunks using pgvector cosine distance. This walkthrough uses browser-side lexical search.',
  ],
  [
    'Rank',
    'The app fuses BM25 and vector rankings, then optionally reranks authorized passages with a local cross-encoder. This simulation ranks only lexical matches.',
  ],
  [
    'Answer',
    'The app compares retrieved passages for possible conflicts, then streams a natural answer with relevant citations. Citation review is approximate. This preview does not call AI.',
  ],
];
