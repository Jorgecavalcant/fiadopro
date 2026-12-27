import { describe, expect, it } from 'vitest';

process.env.RESEND_API_KEY = 're_test_only';
const { escapeHtml } = await import('./email.js');

describe('escapeHtml', () => {
  it('escapa caracteres que podem alterar markup HTML', () => {
    expect(escapeHtml(`<img src=x onerror='x'>&`)).toBe('&lt;img src=x onerror=&#39;x&#39;&gt;&amp;');
  });
});
