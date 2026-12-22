import { crc32, deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unzipFiles, zipFiles } from './zip';

/** Reads a stored ZIP back through its central directory. */
function unzip(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out: Record<string, string> = {};
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint16(local + 8, true)).toBe(0);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    out[name] = decoder.decode(data);
    at += 46 + nameLength;
  }
  return out;
}

function makeDeflatedZip(name: string, text: string): Uint8Array {
  const encoder = new TextEncoder();
  const nameBytes = encoder.encode(name);
  const raw = encoder.encode(text);
  const compressed = new Uint8Array(deflateRawSync(raw));
  const checksum = crc32(raw);

  const local = new Uint8Array(30 + nameBytes.length + compressed.length);
  const l = new DataView(local.buffer);
  l.setUint32(0, 0x04034b50, true);
  l.setUint16(4, 20, true);
  l.setUint16(6, 0x0800, true);
  l.setUint16(8, 8, true);
  l.setUint32(14, checksum, true);
  l.setUint32(18, compressed.length, true);
  l.setUint32(22, raw.length, true);
  l.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);
  local.set(compressed, 30 + nameBytes.length);

  const central = new Uint8Array(46 + nameBytes.length);
  const c = new DataView(central.buffer);
  c.setUint32(0, 0x02014b50, true);
  c.setUint16(4, 20, true);
  c.setUint16(6, 20, true);
  c.setUint16(8, 0x0800, true);
  c.setUint16(10, 8, true);
  c.setUint32(16, checksum, true);
  c.setUint32(20, compressed.length, true);
  c.setUint32(24, raw.length, true);
  c.setUint16(28, nameBytes.length, true);
  c.setUint32(42, 0, true);
  central.set(nameBytes, 46);

  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, 1, true);
  e.setUint16(10, 1, true);
  e.setUint32(12, central.length, true);
  e.setUint32(16, local.length, true);

  const out = new Uint8Array(local.length + central.length + end.length);
  out.set(local, 0);
  out.set(central, local.length);
  out.set(end, local.length + central.length);
  return out;
}

describe('zipFiles', () => {
  it('stores each file under its path, with a matching CRC', () => {
    const files = { 'tokens/resolver.json': '{\n  "name": "acme"\n}\n', 'tokens/README.md': '# Acme — 토큰\n', 'empty.txt': '' };
    expect(unzip(zipFiles(files))).toEqual(files);
  });

  it('writes the same bytes for the same files', () => {
    expect(zipFiles({ a: 'x' })).toEqual(zipFiles({ a: 'x' }));
  });
});

describe('unzipFiles', () => {
  it('round-trips stored archives from zipFiles', async () => {
    const files = { 'tokens/resolver.json': '{\n  "name": "acme"\n}\n', 'tokens/README.md': '# Acme — 토큰\n', 'empty.txt': '' };
    expect(await unzipFiles(zipFiles(files))).toEqual(files);
  });

  it('inflates deflate-compressed archives including bit-3 data descriptors', async () => {
    const archive = makeDeflatedZip('tokens/resolver.json', '{"name":"deflated","version":"2025.10"}\n');
    expect(await unzipFiles(archive)).toEqual({ 'tokens/resolver.json': '{"name":"deflated","version":"2025.10"}\n' });

    const withDescriptor = new Uint8Array(archive);
    const view = new DataView(withDescriptor.buffer);
    view.setUint16(6, 0x0808, true);
    view.setUint32(14, 0, true);
    view.setUint32(18, 0, true);
    view.setUint32(22, 0, true);
    expect(await unzipFiles(withDescriptor)).toEqual({
      'tokens/resolver.json': '{"name":"deflated","version":"2025.10"}\n',
    });
  });

  it('rejects malformed, encrypted, traversal, and bad-CRC archives', async () => {
    await expect(unzipFiles(new Uint8Array([1, 2, 3]))).rejects.toThrow('Not a valid ZIP archive.');
    const corrupted = zipFiles({ 'a.txt': 'hello' });
    corrupted[35] = (corrupted[35] ?? 0) ^ 0xff;
    await expect(unzipFiles(corrupted)).rejects.toThrow('integrity check failed');
    await expect(unzipFiles(zipFiles({ '../escape.json': '{}' }))).rejects.toThrow('Unsafe ZIP entry path');
    const encrypted = zipFiles({ 'a.txt': 'hello' });
    const eView = new DataView(encrypted.buffer);
    const centralAt = eView.getUint32(encrypted.length - 6, true);
    eView.setUint16(centralAt + 8, 0x0801, true);
    await expect(unzipFiles(encrypted)).rejects.toThrow('Encrypted ZIP archives');
  });
});
