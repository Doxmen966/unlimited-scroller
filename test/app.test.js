import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDatabase } from '../src/database.js';
import { createApp } from '../src/server.js';

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'scroller-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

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
});

test('Health meldet einen Fehler, wenn die Datenbank fehlt', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { db, url } = await start(t);
  assert.equal((await fetch(`${url}/api/health`)).status, 200);
  db.close();
  assert.equal((await fetch(`${url}/api/health`)).status, 500);
});
