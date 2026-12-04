import type { Metadata } from 'next';
import { AppToaster } from '@/components/ui/toaster';
import '@/styles/globals.css';
import '@/styles/pages/paper-landing.css';
import '@/styles/layout/paper-system.css';
import { siteUrl } from '@/lib/site';

const title = 'Context Studio — Your knowledge, connected';
const description =
  'Ask questions about your documents with local AI, hybrid search, and source citations. Explore the open-source RAG workspace powered by Ollama and pgvector.';

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: title, template: '%s | Context Studio' },
  description,
  applicationName: 'Context Studio',
  keywords: ['local AI', 'RAG', 'document search', 'Ollama', 'Supabase', 'pgvector', 'open source'],
  openGraph: {
    type: 'website',
    siteName: 'Context Studio',
    title,
    description,
    images: [
      {
        url: '/images/og-context.png',
        width: 1200,
        height: 630,
        alt: 'Context Studio document search workspace',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/images/twitter-context.png'],
  },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body suppressHydrationWarning>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
