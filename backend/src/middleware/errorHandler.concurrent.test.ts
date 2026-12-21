import { describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { errorHandler } from './errorHandler.js';

describe('conflitos de concorrência', () => {
  it.each(['40P01', '40001'])('responde com erro recuperável para %s', (code) => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const error = Object.assign(new Error('database conflict'), { code });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const next: NextFunction = () => undefined;
      errorHandler(error, {} as Request, { status } as unknown as Response, next);
      expect(status).toHaveBeenCalledWith(409);
      expect(json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.objectContaining({ code: 'CONCURRENT_WRITE_RETRY' }) }));
    } finally { log.mockRestore(); }
  });
});
