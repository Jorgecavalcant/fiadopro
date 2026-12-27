import { describe, expect, it, vi } from 'vitest';

vi.mock('resend', () => ({ Resend: class { emails = { send: vi.fn() }; } }));
import { escapeHtml } from './email.js';

describe('escapeHtml', () => {
  it('escapa caracteres que podem alterar markup HTML', () => {
    expect(escapeHtml(`<img src=x onerror='x'>&`)).toBe('&lt;img src=x onerror=&#39;x&#39;&gt;&amp;');
  });
});
