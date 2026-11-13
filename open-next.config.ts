import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Xedrion AI renders dynamically (force-dynamic routes), so no incremental cache is configured.
export default defineCloudflareConfig();
