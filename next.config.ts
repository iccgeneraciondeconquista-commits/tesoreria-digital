import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
  serverExternalPackages: ['@react-pdf/renderer', 'pdfkit', 'exceljs'],
  // pdfkit lee sus letras (Helvetica) desde archivos sueltos: hay que incluirlos en el servidor de Vercel.
  outputFileTracingIncludes: {
    '/api/**/*': ['./node_modules/pdfkit/js/standard-fonts/**/*', './node_modules/pdfkit/js/data/**/*'],
  },
};

export default nextConfig;
