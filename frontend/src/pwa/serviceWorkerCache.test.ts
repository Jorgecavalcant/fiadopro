import { describe, expect, it } from 'vitest';

// Load the exact classic script imported by sw.js, rather than a duplicate predicate.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function loadCacheMatcher() {
  const source = readFileSync(new URL('../../public/pwa-cache.js', import.meta.url), 'utf8');
  const context: { self: Record<string, unknown> } = { self: {} };
  runInNewContext(source, context);
  return (context.self.FiadoProPwaCache as { isFingerprintAsset: (path: string) => boolean })
    .isFingerprintAsset;
}

describe('service worker asset cache matcher', () => {
  const isFingerprintAsset = loadCacheMatcher();

  it.each([
    '/assets/index-BsNgIAlo.css',
    '/assets/web-DU90zfQK.js',
  ])('matches Vite fingerprinted asset %s', (pathname) => {
    expect(isFingerprintAsset(pathname)).toBe(true);
  });

  it.each([
    '/api/customers-BsNgIAlo.json',
    '/index-BsNgIAlo.html',
    '/assets/index.css',
    '/assets/web-1234.js',
    '/assets/subdir/web-DU90zfQK.js',
  ])('does not match non-asset or non-fingerprinted path %s', (pathname) => {
    expect(isFingerprintAsset(pathname)).toBe(false);
  });
});
