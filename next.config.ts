import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PDFKit loads its standard-font AFM files at runtime. Include them in the
  // serverless function bundle so PDF creation does not fail with ENOENT.
  outputFileTracingIncludes: {
    "/api/files/generate": ["./node_modules/pdfkit/js/data/**/*"],
  },
};

export default nextConfig;

// Lets `next dev` use Cloudflare bindings and env the same way the deployed Worker does.
initOpenNextCloudflareForDev();
