import type { NextConfig } from 'next';
const config: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || '.next',
  serverExternalPackages: ['pdf-parse', 'tesseract.js', 'xlsx'],
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
};
export default config;
