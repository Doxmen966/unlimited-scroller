import { mkdirSync } from 'node:fs';
import { readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_BYTES = 8 * 1024 * 1024;
// Wikimedia drosselt schnelle Abrufe, daher höchstens ein Bild je Sekunde.
const PAUSE_MS = 1000;
const BLOCKED_MS = 10 * 60 * 1000;
const MIN_BLOCKED_MS = 30 * 1000;

export function imageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes.subarray(1, 4).toString('latin1') === 'PNG') return 'image/png';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF'
    && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (bytes.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  return null;
}

// Gesehene Bilder werden nach einem Monat gelöscht, gemerkte bleiben. Wird ein
// gelöschtes Bild doch noch einmal gebraucht, lädt die App es neu.
const EXPIRED = `SELECT card_id AS id FROM card_states GROUP BY card_id
  HAVING MAX(saved) = 0 AND MAX(seen_at) < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 days')`;
// Vorab nur, was noch niemand gesehen hat. Alles andere lädt bei Bedarf.
const UPCOMING = `SELECT id, image_url AS url FROM cards WHERE image_url IS NOT NULL
  AND id NOT IN (SELECT card_id FROM card_states WHERE seen_at IS NOT NULL OR reported = 1) ORDER BY RANDOM()`;

/** Lädt Kartenbilder nacheinander und legt sie im Datenordner ab. */
export function createImages({ db, dataDir, fetchBytes, pauseMs = PAUSE_MS }) {
  const dir = join(dataDir, 'images');
  mkdirSync(dir, { recursive: true });
  const imageUrl = db.prepare('SELECT image_url AS url FROM cards WHERE id = ?');
  const running = new Map();
  let queue = Promise.resolve();
  const blockedUntil = new Map(); // je Server
  const isBlocked = (url) => Date.now() < (blockedUntil.get(new URL(url).host) ?? 0);

  async function download(id, url) {
    if (isBlocked(url)) return null;
    try {
      const bytes = await fetchBytes(url, MAX_BYTES);
      if (!imageType(bytes)) throw new Error('kein unterstütztes Bildformat');
      const file = join(dir, String(id));
      await writeFile(`${file}.tmp`, bytes);
      await rename(`${file}.tmp`, file);
      return bytes;
    } catch (error) {
      if (error.status === 429) {
        blockedUntil.set(new URL(url).host, Date.now() + Math.max(MIN_BLOCKED_MS, error.retryAfterMs ?? BLOCKED_MS));
      }
      console.error(`Bild zu Karte ${id} nicht geladen: ${error.message}`);
      return null;
    } finally {
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
    }
  }

  async function getImage(id) {
    const url = imageUrl.get(id)?.url;
    if (!url) return null;
    let bytes = await readFile(join(dir, String(id))).catch(() => null);
    if (!bytes) {
      if (!running.has(id)) {
        const job = queue.then(() => download(id, url));
        queue = job;
        running.set(id, job);
        job.finally(() => running.delete(id));
      }
      bytes = await running.get(id);
    }
    return bytes && { type: imageType(bytes), bytes };
  }

  /** Lädt Bilder kommender Karten vor und räumt alte weg. */
  async function maintain() {
    const stored = new Set(await readdir(dir));
    for (const { id } of db.prepare(EXPIRED).all()) {
      if (stored.has(String(id))) await rm(join(dir, String(id)), { force: true });
    }
    for (const { id, url } of db.prepare(UPCOMING).all()) {
      if (!stored.has(String(id)) && !isBlocked(url)) await getImage(id);
    }
  }

  return { getImage, maintain };
}
