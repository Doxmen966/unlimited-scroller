import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../src/database.js';

export function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'scroller-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function tempDatabase(t) {
  const db = openDatabase(tempDir(t));
  t.after(() => db.isOpen && db.close());
  return db;
}

let counter = 0;

export function addCard(db, { topic = 'natur', kind = 'fact', image = null, source = null, video = null } = {}) {
  counter++;
  return Number(db.prepare(
    `INSERT INTO cards (source_key, topic, kind, title, text, puzzle, image_url, source, video, source_name, source_url)
     VALUES (?, ?, ?, ?, 'Text', ?, ?, ?, ?, 'Quelle', 'https://example.org/')`,
  ).run(`test:${counter}`, topic, kind, `Karte ${counter}`, kind === 'fact' ? null : '{"answer":1}', image, source, video && JSON.stringify(video)).lastInsertRowid);
}

/** Zufall mit festem Startwert, damit Tests immer gleich ablaufen. */
export function seededRandom(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}
