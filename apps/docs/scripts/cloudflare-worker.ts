import { join } from 'node:path';
import { WORKER_DIR, buildWorker } from '../lib/cloudflareWorker.mjs';
import { MCP_FILES } from '../lib/mcpFiles.mjs';

if (process.env.VERCEL) {
  console.log('VERCEL is set, so no Cloudflare Worker was built.');
  process.exit(0);
}

const docs = join(import.meta.dirname, '..');
const files = buildWorker({ docs, out: join(docs, WORKER_DIR), includes: MCP_FILES });
console.log(`Built the Worker in ${WORKER_DIR}, with ${files.length} files the MCP route reads.`);
