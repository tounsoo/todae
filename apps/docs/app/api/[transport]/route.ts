import { createMcpRoute } from '../../../lib/docs-mcp/route';

// Longer than build_tokens' own time limit, so a stopped build can still report it.
export const maxDuration = 30;

const { GET, POST } = createMcpRoute();

export { GET, POST, GET as DELETE };
