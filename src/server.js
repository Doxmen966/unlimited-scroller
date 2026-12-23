import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { BadRequest, createApi } from './api.js';
import { HttpError } from './http.js';
import { VIDEO_HOSTS } from './sources/videos.js';

const MAX_BODY = 10_000;
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  png: 'image/png',
  woff2: 'font/woff2',
  webmanifest: 'application/manifest+json',
};

const assets = new Map([
  'index.html', 'app.js', 'topics.js', 'zoom.js', 'style.css', 'manifest.webmanifest',
  'icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'fonts/figtree.woff2', 'fonts/young-serif.woff2',
].map((name) => [name === 'index.html' ? '/' : `/${name}`, {
  type: types[name.split('.').at(-1)],
  body: readFileSync(new URL(`../public/${name}`, import.meta.url)),
}]));

async function readJson(request) {
  // Verlangt JSON, damit fremde Webseiten nicht per Formular hierher schreiben.
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw new BadRequest('JSON erwartet');
  }
  let text = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    text += chunk;
    if (text.length > MAX_BODY) throw new BadRequest('Anfrage zu groß');
  }
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new BadRequest('Ungültiges JSON');
  }
  if (body === null || typeof body !== 'object') throw new BadRequest('Objekt erwartet');
  return body;
}

export function createApp({ db, version, getImage = async () => null, loadContext = async () => [], onTopicsChange = () => {} }) {
  const createdAt = db.prepare("SELECT value FROM meta WHERE key = 'created_at'");
  const api = createApi(db, loadContext, onTopicsChange);

  const routes = [
    ['GET', /^\/api\/health$/, () => {
      createdAt.get();
      return { status: 'ok' };
    }],
    ['GET', /^\/api\/status$/, () => ({ version, dataCreatedAt: createdAt.get().value })],
    ['GET', /^\/api\/feed$/, ({ profile, query }) => api.feed(profile(), query)],
    ['GET', /^\/api\/taste$/, ({ profile }) => api.taste(profile())],
    ['GET', /^\/api\/cards\/(\d+)\/context$/, ({ params }) => api.context(Number(params[0]))],
    ['POST', /^\/api\/restart$/, ({ profile }) => api.restart(profile())],
    ['POST', /^\/api\/reset$/, ({ profile }) => api.resetAll(profile())],
    ['POST', /^\/api\/taste\/reset$/, ({ profile }) => api.resetTaste(profile())],
    ['POST', /^\/api\/settings$/, ({ body, profile }) => api.updateSettings(profile(), body)],
    ['POST', /^\/api\/cards\/(\d+)$/, ({ body, params, profile }) => api.updateCard(profile(), Number(params[0]), body)],
    ['GET', /^\/api\/profiles$/, () => api.profiles()],
    ['POST', /^\/api\/profiles$/, ({ body }) => api.addProfile(body)],
    ['POST', /^\/api\/profiles\/(\d+)$/, ({ body, params }) => api.renameProfile(Number(params[0]), body)],
    ['POST', /^\/api\/profiles\/(\d+)\/delete$/, ({ params }) => api.deleteProfile(Number(params[0]))],
  ];

  return createServer(async (request, response) => {
    const send = (status, type, body, cache = 'no-cache') => {
      response.writeHead(status, {
        'Content-Type': type,
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': cache,
        'Content-Security-Policy': `default-src 'self'; media-src ${VIDEO_HOSTS.join(' ')}; frame-ancestors 'none'`,
        // Fremde Server sollen die private Adresse der App nicht erfahren.
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    const sendJson = (status, value) =>
      send(status, 'application/json; charset=utf-8', JSON.stringify(value));

    const method = request.method === 'HEAD' ? 'GET' : request.method;
    const [path, search = ''] = request.url.split(/\?(.*)/s, 2);
    try {
      const asset = assets.get(path);
      if (asset && method === 'GET') return send(200, asset.type, asset.body);

      const image = path.match(/^\/api\/images\/(\d+)$/);
      if (image && method === 'GET') {
        const found = await getImage(Number(image[1]));
        if (!found) return sendJson(404, { error: 'Bild nicht verfügbar' });
        return send(200, found.type, found.bytes, 'private, max-age=31536000, immutable');
      }

      const matching = routes.filter(([, pattern]) => pattern.test(path));
      if (!matching.length && !asset && !image) return sendJson(404, { error: 'Nicht gefunden' });
      const route = matching.find(([allowed]) => allowed === method);
      if (!route) {
        response.setHeader('Allow', matching.length ? matching.map(([allowed]) => allowed).join(', ') : 'GET, HEAD');
        return sendJson(405, { error: 'Methode nicht erlaubt' });
      }
      const [, pattern, handler] = route;
      const result = await handler({
        params: path.match(pattern).slice(1),
        query: new URLSearchParams(search),
        profile: () => api.profileOf(request.headers['x-profile']),
        body: method === 'POST' ? await readJson(request) : undefined,
      });
      return result ? sendJson(200, result) : sendJson(404, { error: 'Nicht gefunden' });
    } catch (error) {
      if (error instanceof BadRequest) return sendJson(400, { error: error.message });
      if (error instanceof HttpError) {
        console.error(`Fehler bei ${path}: ${error.message}`);
        return sendJson(503, { error: 'Quelle gerade nicht erreichbar' });
      }
      console.error(`Fehler bei ${path}:`, error);
      return sendJson(500, { error: 'Interner Fehler' });
    }
  });
}
