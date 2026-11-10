import type { NextConfig } from 'next';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// Static export: the app is a client-side shell with no server routes.
// Every opening loads it from the server; nothing is kept for offline use
// (Workspace Principle 7, docs/architecture.md § 6).
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // Keep `next dev` from writing its own agent rules into the repo.
  agentRules: false,
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
};

export default nextConfig;
