import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Nginx invite access log privacy', () => {
  it('redacts invite path segments and omits raw request and referrer fields', () => {
    const config = readFileSync(new URL('../../../nginx.conf', import.meta.url), 'utf8');
    expect(config).toMatch(/map \$uri \$safe_request_uri/);
    expect(config).toContain('default $uri;');
    expect(config).toContain('~*^/convite/[^/?]+ /convite/[redacted];');
    expect(config).toContain('~*^/api/public/invites/[^/?]+ /api/public/invites/[redacted];');
    const logFormat = config.match(/log_format privacy_safe ([^;]+);/)?.[1] ?? '';
    expect(logFormat).toContain('$safe_request_uri');
    expect(logFormat).not.toContain('$request ');
    expect(logFormat).not.toContain('$http_referer');
    expect(config.match(/location ~\* \^\/(?:api\/public\/invites|convite)\//g)).toHaveLength(2);
    expect(config.match(/error_log \/dev\/null emerg;/g)).toHaveLength(2);
  });
});
