import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { WebSocketServer } from 'ws';

import { createApp } from './app.ts';
import { openDb } from './db.ts';
import { serveWeb } from './web.ts';

const { DATABASE_URL, JWT_SECRET, PORT = '4200', DEMO = '1', ORIGINS = '', PROXIES = '0', WEB_DIR, NODE_ENV, ADMIN_NUMBER, ADMIN_NAME = 'Exams Office', ADMIN_PASSWORD } = process.env;
if (NODE_ENV === 'production' && !DATABASE_URL) throw new Error('DATABASE_URL is missing');
if (NODE_ENV === 'production' && (JWT_SECRET ?? '').length < 32) throw new Error('JWT_SECRET is missing or shorter than 32 characters');

const demo = DEMO === '1';
const db = await openDb(DATABASE_URL);
const { app, tidy, prepare } = createApp(db, {
  secret: JWT_SECRET || randomBytes(32).toString('hex'),
  demo,
  origins: ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
  proxies: Number(PROXIES),
});
await prepare(ADMIN_NUMBER && ADMIN_PASSWORD ? { no: ADMIN_NUMBER, name: ADMIN_NAME, password: ADMIN_PASSWORD } : undefined);
if (WEB_DIR) serveWeb(app, WEB_DIR);

const server = serve(
  { fetch: app.fetch, port: Number(PORT), websocket: { server: new WebSocketServer({ noServer: true, maxPayload: 2048 }) } },
  ({ port }) => console.log(`RedCard server on http://localhost:${port}/api/docs${demo ? ' (demo)' : ''}`),
);

const clean = (): void => void tidy().catch((error) => console.error('[tidy]', error));
clean();
const timer = setInterval(clean, 30 * 60_000);

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    clearInterval(timer);
    server.close(() => void db.close().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  });
