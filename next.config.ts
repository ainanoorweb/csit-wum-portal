import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // exceljs is loaded from node_modules at run time, not bundled (its zip helper has optional add-ons)
  serverExternalPackages: ['exceljs'],
  // Form uploads: 1 MB marks files, 5 MB workbook imports. Assignment and material files (10 MB) go straight
  // from the browser to private storage, so they never pass through here.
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
