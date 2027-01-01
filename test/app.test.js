import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { openDatabase } from '../src/database.js';
import { createApp } from '../src/server.js';
import { tempDir } from './helpers.js';

async function start(t) {
  const db = openDatabase(tempDir(t));
  const server = createApp({ db, version: 'test' }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { db, url: `http://127.0.0.1:${server.address().port}` };
}

test('Daten bleiben erhalten, wenn die App neu startet', (t) => {
  const dir = tempDir(t);
  const first = openDatabase(dir);
  first.exec("UPDATE meta SET value = '2001-02-03T04:05:06Z' WHERE key = 'created_at'");
  first.close();

  const second = openDatabase(dir);
  t.after(() => second.close());
  const row = second.prepare("SELECT value FROM meta WHERE key = 'created_at'").get();
  assert.equal(row.value, '2001-02-03T04:05:06Z');
});

test('Daten einer neueren App-Version werden nicht angefasst', (t) => {
  const dir = tempDir(t);
  const db = openDatabase(dir);
  db.exec('PRAGMA user_version = 999');
  db.close();
  assert.throws(() => openDatabase(dir), /neueren App-Version/);
});

test('Schreiben wartet, während eine Sicherung die Datenbank liest', async (t) => {
  const dir = tempDir(t);
  const db = openDatabase(dir);
  t.after(() => db.close());
  // Eigener Thread, weil das Warten diesen hier anhält.
  const reader = new Worker(`
    const { parentPort, workerData } = require('node:worker_threads');
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(workerData);
    db.exec('BEGIN');
    db.prepare('SELECT * FROM meta').all();
    parentPort.postMessage('liest');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    db.exec('COMMIT');
    db.close();`, { eval: true, workerData: join(dir, 'scroller.db') });
  const finished = once(reader, 'exit');
  await once(reader, 'message');
  db.exec("INSERT INTO meta (key, value) VALUES ('probe', '1')");
  assert.equal(db.prepare("SELECT value FROM meta WHERE key = 'probe'").get().value, '1');
  await finished;
});

test('Startseite und Status werden ausgeliefert', async (t) => {
  const { url } = await start(t);
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Unlimited Scroller/);

  const status = await (await fetch(`${url}/api/status`)).json();
  assert.equal(status.version, 'test');
  assert.ok(!Number.isNaN(Date.parse(status.dataCreatedAt)));
});

test('Unbekannte Pfade und Methoden werden abgelehnt', async (t) => {
  const { url } = await start(t);
  assert.equal((await fetch(`${url}/src/index.js`)).status, 404);
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  assert.equal((await fetch(`${url}/api/cards/1`)).status, 405);
  assert.equal((await fetch(`${url}/api/images/1`)).status, 404);
});

test('Health meldet einen Fehler, wenn die Datenbank fehlt', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { db, url } = await start(t);
  assert.equal((await fetch(`${url}/api/health`)).status, 200);
  db.close();
  assert.equal((await fetch(`${url}/api/health`)).status, 500);
});

test('Beim Update auf Profile bleiben Verlauf, Bewertungen und Einstellungen erhalten', (t) => {
  const dir = tempDir(t);
  const old = openDatabase(dir, 4);
  old.exec(`INSERT INTO cards (id, source_key, topic, kind, title, text, source_name, source_url, seen_at, opinion, saved)
      VALUES (7, 'dewiki:7', 'natur', 'fact', 'Alt', 'Text', 'Quelle', 'https://example.org/', '2026-12-01T10:00:00Z', 'like', 1),
             (8, 'wikidata:launch:Q1', 'tech', 'quiz', 'Neu', 'Text', 'Quelle', 'https://example.org/', NULL, NULL, 0);
    INSERT INTO candidates (key, title, teaser, used) VALUES ('a', 'A', 'Alt', 1), ('b', 'B', 'Verworfen.', 1);
    INSERT INTO meta (key, value) VALUES ('rest_every', '15'), ('disabled_topics', '["it"]'), ('lists_at', '1');`);
  old.close();
  const db = openDatabase(dir);
  t.after(() => db.close());
  const rows = (sql) => db.prepare(sql).all().map((row) => Object.values(row));
  assert.deepEqual(rows('SELECT * FROM card_states'), [[1, 7, '2026-12-01T10:00:00Z', 'like', 1, 0]]);
  assert.deepEqual(rows('SELECT * FROM profile_settings'), [[1, 'disabled_topics', '["it"]'], [1, 'rest_every', '15']]);
  assert.deepEqual(rows('SELECT id, topic FROM cards'), [[7, 'natur'], [8, 'weltraum']]);
  assert.deepEqual(rows("SELECT key FROM candidates WHERE used = 0"), [['b']]);
  assert.deepEqual(rows("SELECT key FROM meta"), [['created_at']]);
});
