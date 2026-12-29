import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// Load environment variables
dotenv.config();

// Import routes
import authRoutes from './routes/auth.js';
import healthRoutes from './routes/health.js';
import debtsRoutes from './routes/debts.js';
import usersRoutes from './routes/users.js';
import customersRoutes from './routes/customers.js';
import cnpjLookup from './routes/cnpjLookup.js';
import transactionsRoutes from './routes/transactions.js';
import syncRoutes from './routes/sync.js';
import eventsRoutes from './routes/events.js';
import inboxRoutes from './routes/inbox.js';
import adminRoutes from './routes/admin.js';
import billingRoutes from './routes/billing.js';
import aiRoutes, { adminAiConfigRouter } from './routes/ai.js';
import sponsorRoutes from './routes/sponsors.js';
import adminSponsorRoutes from './routes/adminSponsors.js';
import customerInvitesRouter, { publicCustomerInvitesRouter } from './routes/customerInvites.js';
import { ensureAdminRole } from './services/linking.js';
import { startAccountPurgeScheduler } from './services/accountPurge.js';
import { redactInvitePath } from './utils/redactInvitePath.js';
import { configureTrustedProxy } from './utils/trustedProxy.js';

// Import middleware
import cookieParser from 'cookie-parser';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { rateLimiter, authRateLimiter } from './middleware/rateLimiter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
// Segurança: não anuncia o framework e envia os cabeçalhos padrão do helmet.
app.disable('x-powered-by');
configureTrustedProxy(app);
const PORT = process.env.PORT || 4000;

// ===== MIDDLEWARE =====

// Cabeçalhos de segurança (HSTS, nosniff, frame, referrer, CSP). A API atende
// o site e o app (origem https://localhost no Capacitor), por isso os recursos
// podem ser lidos por origens permitidas no CORS.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS
app.use(
  cors({
    origin: process.env.CORS_ORIGIN?.split(',') || 'http://localhost:3000',
    credentials: true,
  }),
);

// Stripe exige o corpo bruto para validar Stripe-Signature.
app.use('/api/billing/webhook/stripe', express.raw({ type: 'application/json', limit: '1mb' }));

// Body parsing
// Limite maior só para /api/ai/read-document: imagem/documento em base64 (até
// 15MB de arquivo real, ver MAX_IMAGE_BYTES em routes/ai.ts) infla ~33% + overhead
// do envelope JSON. Como o body-parser marca `req._body` após parsear, o parser
// geral abaixo (10mb) não reprocessa a mesma requisição — só as demais rotas
// ficam com o limite padrão.
app.use('/api/ai/read-document', express.json({ limit: '15mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(cookieParser());

// Request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${redactInvitePath(req.path)}`);
  next();
});

// ===== RATE LIMITING =====
app.use('/api/', rateLimiter);
app.use('/api/auth/login', authRateLimiter);
app.use('/api/auth/register', authRateLimiter);

// ===== ROUTES =====

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/debts', debtsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/customers', customersRoutes);
app.use('/api/cnpj-lookup', cnpjLookup);
app.use('/api/customer-invites', customerInvitesRouter);
app.use('/api/public/invites', publicCustomerInvitesRouter);
app.use('/api/transactions', transactionsRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminAiConfigRouter);
app.use('/api/admin/sponsors', adminSponsorRoutes);
app.use('/api/sponsors', sponsorRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api', inboxRoutes);

// 404 handler
app.use(notFoundHandler);

// Error handler (must be last)
app.use(errorHandler);

// ===== SERVER =====

const server = app.listen(PORT, () => {
  // Bootstrap idempotente: promove o ADMIN_EMAIL a admin se a conta já existir
  void ensureAdminRole();
  startAccountPurgeScheduler();
  console.log(`🚀 Fiado Pro Backend running on port ${PORT}`);
  console.log(`📡 Environment: ${process.env.NODE_ENV}`);
  console.log(`🔐 CORS enabled for: ${process.env.CORS_ORIGIN || 'http://localhost:3000'}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

export default app;
