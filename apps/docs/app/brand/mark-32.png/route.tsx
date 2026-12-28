import { brandTile } from '../../../lib/og/brandTile';

export const dynamic = 'force-static';

export function GET() {
  return brandTile(32, 6);
}
