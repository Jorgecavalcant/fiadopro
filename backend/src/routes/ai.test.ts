import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import type { AddressInfo } from 'net';
import {
  ReadDocumentSchema,
  AnalyzeCustomerSchema,
  estimateBase64Bytes,
  MAX_IMAGE_BYTES,
} from './ai.js';

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));
vi.mock('../config/database.js', () => ({ query: queryMock }));

import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer, type Server } from 'http';
import { errorHandler, notFoundHandler } from '../middleware/errorHandler.js';
import { signToken } from '../utils/jwt.js';
import { adminAiConfigRouter } from './ai.js';

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/admin', adminAiConfigRouter);
app.use(notFoundHandler);
app.use(errorHandler);

let server: Server;
let baseUrl: string;
const ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const adminToken = signToken({ sub: ADMIN_ID, email: 'admin@example.test' });
const config = {
  chat_model: 'vendor/chat-model',
  vision_model: 'vendor/vision-model',
  enabled: true,
  chat_fallbacks: ['vendor/chat-backup'],
  vision_fallbacks: ['vendor/vision-backup'],
};

beforeAll(async () => {
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => queryMock.mockReset());

const adminHeaders = { Cookie: `fiado_token=${adminToken}` };

describe('GET/PUT /api/admin/ai-config', () => {
  it('salva o modelo e o devolve em um novo GET', async () => {
    let stored = { ...config };
    queryMock.mockImplementation(async (sql: string | undefined, params: unknown[] = []) => {
      if (sql?.includes('FROM users WHERE id = $1')) return { rows: [{ role: 'admin' }] };
      if (sql?.includes('FROM ai_config')) return { rows: [stored] };
      if (sql?.includes('INSERT INTO ai_config')) {
        stored = {
          chat_model: params[5] ? (params[0] as string) : stored.chat_model,
          vision_model: params[6] ? (params[1] as string) : stored.vision_model,
          enabled: params[7] ? (params[2] as boolean) : stored.enabled,
          chat_fallbacks: params[8] ? (params[3] as string[]) : stored.chat_fallbacks,
          vision_fallbacks: params[9] ? (params[4] as string[]) : stored.vision_fallbacks,
        };
        return { rows: [stored] };
      }
      return { rows: [] };
    });

    const save = await fetch(`${baseUrl}/api/admin/ai-config`, {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatModel: 'custom/updated-chat' }),
    });
    expect(save.status).toBe(200);
    expect(((await save.json()) as { config: typeof config }).config.chat_model).toBe(
      'custom/updated-chat',
    );
    expect(stored).toEqual({ ...config, chat_model: 'custom/updated-chat' });

    const read = await fetch(`${baseUrl}/api/admin/ai-config`, { headers: adminHeaders });
    expect(read.status).toBe(200);
    expect(((await read.json()) as { config: typeof config }).config.chat_model).toBe(
      'custom/updated-chat',
    );
  });

  it('cria a configuração quando ainda não existe uma linha', async () => {
    let stored: typeof config | null = null;
    queryMock.mockImplementation(async (sql: string | undefined, params: unknown[] = []) => {
      if (sql?.includes('FROM users WHERE id = $1')) return { rows: [{ role: 'admin' }] };
      if (sql?.includes('FROM ai_config')) return { rows: stored ? [stored] : [] };
      if (sql?.includes('INSERT INTO ai_config')) {
        stored = {
          chat_model: params[0] as string,
          vision_model: params[1] as string,
          enabled: params[2] as boolean,
          chat_fallbacks: params[3] as string[],
          vision_fallbacks: params[4] as string[],
        };
        return { rows: [stored] };
      }
      return { rows: [] };
    });

    const save = await fetch(`${baseUrl}/api/admin/ai-config`, {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatModel: 'custom/first-model' }),
    });
    expect(save.status).toBe(200);
    expect(((await save.json()) as { config: typeof config }).config).toMatchObject({
      chat_model: 'custom/first-model',
      vision_model: 'google/gemma-4-31b-it:free',
    });

    const read = await fetch(`${baseUrl}/api/admin/ai-config`, { headers: adminHeaders });
    expect(read.status).toBe(200);
    expect(((await read.json()) as { config: typeof config }).config.chat_model).toBe(
      'custom/first-model',
    );
  });

  it('recusa ID vazio e devolve erro de validação visível', async () => {
    queryMock.mockImplementation(async (sql: string | undefined) =>
      sql?.includes('FROM users WHERE id = $1') ? { rows: [{ role: 'admin' }] } : { rows: [] },
    );
    const response = await fetch(`${baseUrl}/api/admin/ai-config`, {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatModel: '' }),
    });
    const body = (await response.json()) as { error: { message: string; code: string } };
    expect(response.status).toBe(400);
    expect(body.error.message).toBeTruthy();
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('estimateBase64Bytes', () => {
  it('estima o tamanho real de um base64 sem padding', () => {
    // "Man" (3 bytes) codifica em base64 como "TWFu" (4 chars, sem padding)
    expect(estimateBase64Bytes('TWFu')).toBe(3);
  });

  it('ignora o prefixo data URI se vier junto por engano', () => {
    const withPrefix = 'data:image/png;base64,TWFu';
    // O prefixo não é base64 válido, mas a função só precisa de uma estimativa
    // conservadora — o importante é nunca subestimar o tamanho real do arquivo.
    expect(estimateBase64Bytes(withPrefix)).toBeGreaterThanOrEqual(estimateBase64Bytes('TWFu'));
  });
});

describe('ReadDocumentSchema — validação de mime e tamanho', () => {
  const validPayload = {
    image: { data: 'TWFu', mimeType: 'image/jpeg' as const },
  };

  it('aceita mime types permitidos (jpeg/png/webp/pdf)', () => {
    for (const mimeType of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const) {
      const result = ReadDocumentSchema.safeParse({ image: { data: 'TWFu', mimeType } });
      expect(result.success).toBe(true);
    }
  });

  it('rejeita mime type fora do allowlist', () => {
    const result = ReadDocumentSchema.safeParse({
      image: { data: 'TWFu', mimeType: 'application/zip' },
    });
    expect(result.success).toBe(false);
  });

  it('rejeita imagem maior que 15MB', () => {
    // Gera um base64 cujo tamanho decodificado estoura MAX_IMAGE_BYTES.
    const oversizedBase64 = 'A'.repeat(Math.ceil((MAX_IMAGE_BYTES + 1024) / 3) * 4);
    const result = ReadDocumentSchema.safeParse({
      image: { data: oversizedBase64, mimeType: 'image/png' },
    });
    expect(result.success).toBe(false);
  });

  it('aceita payload válido com hint opcional', () => {
    const result = ReadDocumentSchema.safeParse({ ...validPayload, hint: 'recibo de mercado' });
    expect(result.success).toBe(true);
  });

  it('rejeita quando falta image.data', () => {
    const result = ReadDocumentSchema.safeParse({ image: { mimeType: 'image/jpeg' } });
    expect(result.success).toBe(false);
  });
});

describe('AnalyzeCustomerSchema', () => {
  it('aceita modo customer com transações', () => {
    const result = AnalyzeCustomerSchema.safeParse({
      customer: { name: 'Maria', balance: 150.5 },
      transactions: [{ type: 'DEBT', amount: 100, description: 'Fiado', timestamp: 123 }],
      language: 'pt-BR',
    });
    expect(result.success).toBe(true);
  });

  it('aplica defaults quando campos opcionais faltam', () => {
    const result = AnalyzeCustomerSchema.parse({});
    expect(result.transactions).toEqual([]);
    expect(result.language).toBe('pt-BR');
    expect(result.mode).toBe('customer');
  });

  it('aceita modo business com stats', () => {
    const result = AnalyzeCustomerSchema.safeParse({
      mode: 'business',
      stats: { totalReceivable: 500, activeCustomers: 10 },
    });
    expect(result.success).toBe(true);
  });
});
