import type { NextConfig } from 'next';
const config: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || '.next',
  serverExternalPackages: [
    'pdf-parse',
    'tesseract.js',
    'xlsx',
    '@huggingface/transformers',
    'onnxruntime-node',
  ],
  async headers() {
    return [
      {
        source: '/invite',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
};
export default config;
