/** Public origin for crawler-facing metadata; independent from invitation URLs. */
export const siteUrl = new URL(process.env.SITE_URL || 'https://context.webannotates.com');

export const siteTitle = 'Context Studio — Your knowledge, connected';
export const siteDescription =
  'Ask questions about your documents with local AI, hybrid search, and source citations. Explore the open-source RAG workspace powered by Ollama and pgvector.';

export const socialImages = [
  {
    url: '/images/social/context-og-v2.jpg',
    width: 1200,
    height: 630,
    type: 'image/jpeg',
    alt: 'Context Studio document search workspace',
  },
  {
    url: '/images/social/context-square-v2.jpg',
    width: 1200,
    height: 1200,
    type: 'image/jpeg',
    alt: 'Context Studio document search workspace',
  },
];
