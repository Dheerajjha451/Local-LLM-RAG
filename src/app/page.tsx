import { LandingPage } from '@/components/organisms/landing-page';
import type { Metadata } from 'next';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Page() {
  return <LandingPage />;
}
