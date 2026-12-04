import { LandingPage } from '@/components/organisms/landing-page';
import type { Metadata } from 'next';
import { siteTitle, siteDescription, socialImages } from '@/lib/site';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: 'Context Studio',
    url: '/',
    title: siteTitle,
    description: siteDescription,
    images: socialImages,
  },
};

export default function Page() {
  return <LandingPage />;
}
