import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';
import { compress } from 'hono/compress';

/** Serves the exported web app. Any address that is not a file opens the app, which picks the page itself. */
export function serveWeb(app: Hono<any>, root: string): void {
  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));
  app.use(compress());
  app.get('*', serveStatic({
    root,
    onFound: (path, c) => {
      // Files under _expo and assets carry a fingerprint in their name, so they never change.
      c.header('cache-control', /[/\\](_expo|assets)[/\\]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));
  app.get('*', async (c, next) => {
    if (/\.\w+$/.test(c.req.path)) return next();
    c.header('cache-control', 'no-cache');
    return serveStatic({ root, path: 'index.html' })(c, next);
  });
}
