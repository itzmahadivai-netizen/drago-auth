import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { checkDbConnectivity } from './db/client';
import { ensureOwnerFromEnv } from './db/bootstrap';
import { authRoutes } from './routes/auth';
import { adminRoutes } from './routes/admin';
import { v1Routes } from './routes/v1';

export const app = new Hono().basePath('/api');

// Ensure env-configured OWNER seed runs lazily once per cold start
let bootPromise: Promise<unknown> | null = null;
app.use('*', async (c, next) => {
  if (!bootPromise) {
    bootPromise = ensureOwnerFromEnv().catch(() => null);
  }
  await bootPromise;

  // Baseline security headers
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  await next();
});

app.use(
  '*',
  cors({
    origin: (origin) => {
      const allowed = process.env.CORS_ALLOWED_ORIGINS?.split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!allowed || allowed.length === 0) return origin || '*';
      return allowed.includes(origin) ? origin : allowed[0];
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

app.get('/health', async (c) => {
  try {
    const db = await checkDbConnectivity();
    return c.json({
      status: 'ok',
      db: db.ok,
      driver: db.driver,
      latencyMs: db.latencyMs,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return c.json(
      {
        status: 'error',
        db: false,
        error: (err as Error).message,
      },
      500
    );
  }
});

app.route('/auth', authRoutes);
app.route('/admin', adminRoutes);
app.route('/v1', v1Routes);

app.notFound((c) => c.json({ error: 'API route not found.' }, 404));

app.onError((err, c) => {
  console.error('[DRAGO API ERROR]', err);
  return c.json({ error: 'Internal server error.' }, 500);
});
