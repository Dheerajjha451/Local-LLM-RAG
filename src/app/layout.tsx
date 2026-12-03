import type { Metadata } from 'next';
import { AppToaster } from '@/components/ui/toaster';
import '@/styles/globals.css';
export const metadata: Metadata = {
  title: 'Context Studio — Your knowledge, connected',
  description: 'A focused workspace for retrieval augmented generation.',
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
