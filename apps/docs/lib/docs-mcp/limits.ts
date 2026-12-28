import { MAX_BYTES, MAX_FILES } from './build';

export const MAX_REQUEST_BYTES = 4 * MAX_BYTES;

export const BUILD_TOOL_INPUT_ELEMENTS = MAX_BYTES / 2 + MAX_FILES + 3;

export const TOOL_INPUT_ELEMENTS = 1024;

export const MAX_REQUEST_DEPTH = 256;

export const BUILD_TOOL = 'build_tokens';

export async function readBody(request: Request, limit = MAX_REQUEST_BYTES): Promise<string | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  // TextDecoder drops a leading byte order mark, as the handler's own request.json() does.
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export const MAX_REQUEST_TOOL_CALLS = 4;

export function toolCalls(body: unknown): { name: unknown; arguments: unknown }[] {
  const calls: { name: unknown; arguments: unknown }[] = [];
  for (const message of Array.isArray(body) ? body : [body]) {
    if (!message || typeof message !== 'object' || (message as { method?: unknown }).method !== 'tools/call') continue;
    const params = (message as { params?: unknown }).params;
    const { name, arguments: args } = params && typeof params === 'object' ? (params as { name?: unknown; arguments?: unknown }) : {};
    calls.push({ name, arguments: args });
  }
  return calls;
}

export function countElements(values: readonly unknown[], max: number): number {
  let count = 0;
  const stack = [...values];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== 'object') continue;
    for (const child of Array.isArray(node) ? node : Object.values(node)) {
      if (++count > max) return count;
      if (child !== null && typeof child === 'object') stack.push(child);
    }
  }
  return count;
}

export function hasMoreKeysThan(value: unknown, max: number): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  let count = 0;
  for (const key in value) {
    if (Object.prototype.hasOwnProperty.call(value, key) && ++count > max) return true;
  }
  return false;
}

export const MAX_REQUEST_ELEMENTS = 2 * TOOL_INPUT_ELEMENTS;

export const MAX_REQUEST_KEY_LENGTH = 128;

export type BodyProblem = 'deep' | 'elements' | 'key' | 'file-elements' | 'file-bytes';

export function inspectBody(body: unknown, files: ReadonlySet<object>): BodyProblem | null {
  let outside = 0;
  let inside = 0;
  let insideBytes = 0;
  const stack: [unknown, number, boolean][] = [[body, 0, false]];
  while (stack.length > 0) {
    const [node, depth, inFiles] = stack.pop()!;
    if (node === null || typeof node !== 'object') continue;
    if (depth >= MAX_REQUEST_DEPTH) return 'deep';
    const filesNode = files.has(node);
    const childInFiles = inFiles || filesNode;
    // Children are visited one at a time rather than copied out first, so a huge object stops at the cap.
    const visit = (child: unknown, key: string | null): BodyProblem | null => {
      if (childInFiles) {
        if (++inside > BUILD_TOOL_INPUT_ELEMENTS) return 'file-elements';
        // A file's name is not part of its JSON, so only keys below the files object count.
        if (key !== null && !filesNode) insideBytes += key.length + 3;
        // A file sent as a string is measured as its text, so its own quotes don't count.
        if (typeof child === 'string') insideBytes += filesNode ? child.length : child.length + 2;
        else insideBytes += child !== null && typeof child === 'object' ? 2 : 1;
        if (insideBytes > MAX_BYTES) return 'file-bytes';
      } else {
        if (++outside > MAX_REQUEST_ELEMENTS) return 'elements';
        if (key !== null && key.length > MAX_REQUEST_KEY_LENGTH) return 'key';
      }
      if (child !== null && typeof child === 'object') stack.push([child, depth + 1, childInFiles]);
      return null;
    };
    if (Array.isArray(node)) {
      for (const child of node) {
        const problem = visit(child, null);
        if (problem) return problem;
      }
    } else {
      for (const key in node) {
        if (!Object.prototype.hasOwnProperty.call(node, key)) continue;
        const problem = visit((node as Record<string, unknown>)[key], key);
        if (problem) return problem;
      }
    }
  }
  return null;
}
