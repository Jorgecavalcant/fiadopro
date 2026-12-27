import express from 'express';
import { describe, expect, it } from 'vitest';
import { configureTrustedProxy, parseTrustedProxyHops } from './trustedProxy.js';

describe('trusted proxy configuration', () => {
  it('accepts only a fixed, bounded proxy hop count', () => {
    expect(parseTrustedProxyHops('2')).toBe(2);
    expect(parseTrustedProxyHops(undefined)).toBeNull();
    expect(parseTrustedProxyHops('true')).toBeNull();
    expect(parseTrustedProxyHops('3')).toBeNull();
  });

  it('uses the validated hop count so IP limits can identify the caller behind Caddy and Nginx', async () => {
    const app = express();
    configureTrustedProxy(app, '2');
    app.get('/whoami', (req, res) => res.json({ ip: req.ip }));
    const server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('test server failed to start');
      const response = await fetch(`http://127.0.0.1:${address.port}/whoami`, {
        headers: { 'X-Forwarded-For': '203.0.113.8, 192.0.2.8' },
      });
      expect(((await response.json()) as { ip: string }).ip).toBe('203.0.113.8');
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });
});
