import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import dotenv from 'dotenv';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { createApp } from '../worker/app';
import { LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_PASSWORD } from '../worker/auth';
import { appEnvFromProcess } from '../worker/env';

dotenv.config();

const port = Number(process.env.PORT || 3000);
const env = appEnvFromProcess(`http://localhost:${port}`);
const app = createApp(env);

async function nodeToWeb(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host || `127.0.0.1:${port}`;
  const url = `http://${host}${req.url || '/'}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }
  const method = req.method || 'GET';
  if (method === 'GET' || method === 'HEAD') return new Request(url, { method, headers });
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const body = Buffer.concat(chunks);
  return new Request(url, { method, headers, body: body.byteLength ? body : undefined });
}

async function writeResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });
  const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  if (cookies.length) res.setHeader('set-cookie', cookies);
  const buffer = Buffer.from(await response.arrayBuffer());
  res.end(buffer);
}

async function main(): Promise<void> {
  let vite: ViteDevServer;
  const server = createServer(async (req, res) => {
    const path = (req.url || '/').split('?')[0] || '/';
    if (path.startsWith('/api') || path === '/sitemap.xml' || path === '/robots.txt') {
      try {
        const response = await app.fetch(await nodeToWeb(req));
        await writeResponse(res, response);
      } catch (error) {
        console.error(error);
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Server error' }));
      }
      return;
    }
    vite.middlewares(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
    });
  });

  vite = await createViteServer({
    server: { middlewareMode: true, hmr: { server } },
    appType: 'spa',
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`CruzElectric dev server http://0.0.0.0:${port}`);
    if (!env.databaseUrl) {
      console.log(`Local admin ${LOCAL_ADMIN_EMAIL} / ${LOCAL_ADMIN_PASSWORD}`);
    }
  });
}

void main();
