/* Shared with the frontend unit tests; keep this classic script compatible with service workers. */
self.FiadoProPwaCache = {
  isFingerprintAsset(pathname) {
    return /^\/assets\/[^/]+-[a-z0-9]{8,}\.[a-z0-9]+$/i.test(pathname);
  },
};
