import type { Metadata } from 'next';
import { AppToaster } from '@/components/ui/toaster';
import '@/styles/globals.css';
import '@/styles/pages/paper-landing.css';
import '@/styles/layout/paper-system.css';
import { siteUrl, siteTitle, siteDescription, socialImages } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: siteTitle, template: '%s | Context Studio' },
  description: siteDescription,
  applicationName: 'Context Studio',
  keywords: ['local AI', 'RAG', 'document search', 'Ollama', 'Supabase', 'pgvector', 'open source'],
  openGraph: {
    type: 'website',
    siteName: 'Context Studio',
    title: siteTitle,
    description: siteDescription,
    images: socialImages,
  },
  twitter: {
    card: 'summary_large_image',
    title: siteTitle,
    description: siteDescription,
    images: [
      {
        url: '/images/social/context-twitter-v2.jpg',
        alt: 'Context Studio document search workspace',
      },
    ],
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
