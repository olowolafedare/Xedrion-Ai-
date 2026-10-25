import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PDFKit loads its standard-font AFM files at runtime. Include them in the
  // serverless function bundle so PDF creation does not fail with ENOENT.
  outputFileTracingIncludes: {
    "/api/files/generate": ["./node_modules/pdfkit/js/data/**/*"],
  },
};

export default nextConfig;
