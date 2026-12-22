import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // Uploads through forms: 1 MB marks files, 5 MB workbook imports; Phase 6 raises this for 10 MB files (checked again in each action)
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  // the blank template is served to the HOD from data/, so include it in the deployed build
  outputFileTracingIncludes: { '/admin/import/template': ['./data/Portal_Blank_Template.xlsx'] },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};
export default config;
