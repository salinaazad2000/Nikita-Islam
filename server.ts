import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer as createViteServer } from 'vite';
import { dashboardRouter } from './src/server/routes/dashboard.ts';
import { catalogRouter } from './src/server/routes/catalog.ts';
import { ordersRouter } from './src/server/routes/orders.ts';
import { operationsRouter } from './src/server/routes/operations.ts';
import { storefrontRouter } from './src/server/routes/storefront.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT ?? 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);

  // Secure HTTP headers (iframe-compatible for AI Studio preview)
  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Rate limiting on API routes
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 400,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again shortly.' },
  });

  const checkoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many order attempts. Please wait a few minutes.' },
  });

  app.use('/api', apiLimiter);
  app.use('/api/store/orders', checkoutLimiter);

  // Path-confined uploaded product images endpoint
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.get('/uploads/:filename', (req, res) => {
    const safeFile = path.basename(req.params.filename);
    const resolved = path.resolve(uploadsDir, safeFile);
    if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'File not found' });
    }
    return res.sendFile(resolved);
  });

  // Health probe (no DB startup probe)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', brand: 'NIKITA' });
  });

  // Mount API routes
  app.use('/api/store', storefrontRouter);
  app.use('/api', dashboardRouter);
  app.use('/api', catalogRouter);
  app.use('/api', ordersRouter);
  app.use('/api', operationsRouter);

  // API 404 handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Global error handler (never leak raw stack traces)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(400).json({ error: err.message || 'Request processing error' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NIKITA Backend & Admin Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
