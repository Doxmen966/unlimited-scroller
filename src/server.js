import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const publicFile = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url));

const assets = new Map([
  ['/', { type: 'text/html; charset=utf-8', body: publicFile('index.html') }],
  ['/app.js', { type: 'text/javascript; charset=utf-8', body: publicFile('app.js') }],
  ['/style.css', { type: 'text/css; charset=utf-8', body: publicFile('style.css') }],
  ['/icon.png', { type: 'image/png', body: publicFile('icon.png') }],
]);

export function createApp({ db, version }) {
  const createdAt = db.prepare("SELECT value FROM meta WHERE key = 'created_at'");

  const api = new Map([
    ['/api/health', () => {
      createdAt.get();
      return { status: 'ok' };
    }],
    ['/api/status', () => ({ version, dataCreatedAt: createdAt.get().value })],
  ]);

  return createServer((request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, {
        'Content-Type': type,
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-cache',
        'Content-Security-Policy': "default-src 'self'",
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    const sendJson = (status, value) =>
      send(status, 'application/json; charset=utf-8', JSON.stringify(value));

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.setHeader('Allow', 'GET, HEAD');
      return sendJson(405, { error: 'Methode nicht erlaubt' });
    }

    const path = request.url.split('?', 1)[0];
    const asset = assets.get(path);
    if (asset) return send(200, asset.type, asset.body);

    const handler = api.get(path);
    if (!handler) return sendJson(404, { error: 'Nicht gefunden' });
    try {
      return sendJson(200, handler());
    } catch (error) {
      console.error(`Fehler bei ${path}:`, error);
      return sendJson(500, { error: 'Interner Fehler' });
    }
  });
}
