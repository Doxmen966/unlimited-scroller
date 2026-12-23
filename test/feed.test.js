import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { PUZZLE_KINDS, TOPICS as ALL_TOPICS } from '../public/topics.js';
import { pickCards, puzzleType, topicWeights } from '../src/feed.js';
import { HttpError } from '../src/http.js';
import { createApp } from '../src/server.js';
import { addCard, seededRandom, tempDatabase } from './helpers.js';

const TOPICS = ['natur', 'tech', 'it', 'geo', 'gesch'];

async function start(t, db, options) {
  const server = createApp({ db, version: 'test', ...options }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const headers = {};
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    headers,
    get: async (path) => (await fetch(url + path, { headers })).json(),
    post: (path, body) => fetch(url + path, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
    url,
  };
}

test('Gesehene und gemeldete Karten kommen nicht wieder', async (t) => {
  const db = tempDatabase(t);
  const [seen, reported, open] = [addCard(db), addCard(db), addCard(db)];
  const app = await start(t, db);
  await app.post(`/api/cards/${seen}`, { seen: true });
  await app.post(`/api/cards/${reported}`, { reported: true });
  const { cards } = await app.get('/api/feed?count=10');
  assert.deepEqual(cards.map(({ id }) => id), [open]);
  assert.deepEqual((await app.get(`/api/feed?exclude=${open}`)).cards, []);
});

test('Jede vierte Karte ist ein Rätsel, auch über mehrere Abrufe', (t) => {
  const db = tempDatabase(t);
  for (const topic of TOPICS) {
    for (let i = 0; i < 10; i++) {
      addCard(db, { topic });
      addCard(db, { topic, kind: 'quiz' });
    }
  }
  const random = seededRandom();
  const first = pickCards(db, 1, { count: 5, random });
  const second = pickCards(db, 1, { count: 7, position: 5, exclude: first.map(({ id }) => id), random });
  const kinds = [...first, ...second].map(({ kind }) => kind === 'fact');
  assert.deepEqual(kinds, [true, true, true, false, true, true, true, false, true, true, true, false]);
});

test('Likes bringen mehr aus einem Thema, ohne die anderen zu verdrängen', (t) => {
  const db = tempDatabase(t);
  for (const topic of TOPICS) for (let i = 0; i < 300; i++) addCard(db, { topic });
  for (const [opinion, topic] of [['like', 'geo'], ['less', 'it']]) {
    db.prepare(`INSERT INTO card_states (profile_id, card_id, opinion)
      SELECT 1, id, ? FROM cards WHERE topic = ? LIMIT 10`).run(opinion, topic);
  }
  const { natur, it, geo, musik } = topicWeights(db, 1);
  assert.deepEqual({ natur, it, geo, musik }, { natur: 3, it: 0.5, geo: 23, musik: 3 });
  const counts = Object.groupBy(pickCards(db, 1, { count: 300, random: seededRandom() }), ({ topic }) => topic);
  for (const topic of TOPICS) assert.ok(counts[topic]?.length > 0, topic);
  for (const topic of ['natur', 'tech', 'it', 'gesch']) assert.ok(counts.geo.length > counts[topic].length);
});

test('Bewertung, Merken und Pausenabstand werden gespeichert', async (t) => {
  const db = tempDatabase(t);
  const id = addCard(db);
  const app = await start(t, db);
  await app.post(`/api/cards/${id}`, { opinion: 'like', saved: true });
  await app.post('/api/settings', { restEvery: 15 });
  let taste = await app.get('/api/taste');
  assert.equal(taste.weights.natur, 5);
  assert.equal(taste.saved[0].id, id);
  assert.equal(taste.restEvery, 15);

  await app.post('/api/taste/reset', {});
  taste = await app.get('/api/taste');
  assert.equal(taste.weights.natur, 3);
  assert.equal(taste.saved.length, 1);
});

test('Ungültige Eingaben und fremde Formulare werden abgelehnt', async (t) => {
  const db = tempDatabase(t);
  const id = addCard(db);
  const app = await start(t, db);
  assert.equal((await app.post(`/api/cards/${id}`, { opinion: 'super' })).status, 400);
  assert.equal((await app.post('/api/settings', { restEvery: 3 })).status, 400);
  assert.equal((await app.post('/api/cards/999', { seen: true })).status, 404);
  assert.equal((await fetch(`${app.url}/api/feed?count=viel`)).status, 400);
  const form = await fetch(`${app.url}/api/cards/${id}`, { method: 'POST', body: '{"reported":true}' });
  assert.equal(form.status, 400);
});

test('Rätselarten wechseln sich ab, auch wenn eine Art überwiegt', (t) => {
  const db = tempDatabase(t);
  for (let i = 0; i < 12; i++) addCard(db);
  const add = db.prepare(`INSERT INTO cards (source_key, topic, kind, title, text, puzzle, source_name, source_url)
    VALUES (?, 'it', ?, 'Rätsel', 'Text', '{"answer":1}', 'Quelle', 'https://example.org/')`);
  for (let i = 0; i < 30; i++) add.run(`bits:${i}`, 'bits');
  for (const type of ['capital', 'element', 'hex']) add.run(`wikidata:${type}:1`, 'quiz');
  const cards = pickCards(db, 1, { count: 16, random: seededRandom() }).filter(({ kind }) => kind !== 'fact');
  assert.equal(new Set(cards.map(({ source_key: key }) => puzzleType(key))).size, 4);
});

test('Von vorne anfangen zeigt Gesehenes wieder und behält Gemerktes', async (t) => {
  const db = tempDatabase(t);
  const [first, reported] = [addCard(db), addCard(db)];
  const app = await start(t, db);
  await app.post(`/api/cards/${first}`, { seen: true, saved: true });
  await app.post(`/api/cards/${reported}`, { seen: true, reported: true });
  assert.deepEqual((await app.get('/api/taste')).recent.map(({ id }) => id), [first]);
  await app.post('/api/restart', {});
  const { cards } = await app.get('/api/feed');
  assert.deepEqual(cards.map(({ id, saved }) => [id, saved]), [[first, true]]);
});

test('Alles zurücksetzen löscht jede Spur, aber nicht den Vorrat', async (t) => {
  const db = tempDatabase(t);
  const id = addCard(db);
  const app = await start(t, db);
  await app.post(`/api/cards/${id}`, { seen: true, saved: true, opinion: 'like', reported: true });
  await app.post('/api/settings', { restEvery: 0, disabledTopics: ['natur'], disabledPuzzles: ['logik'] });
  assert.equal((await app.post('/api/reset', {})).status, 200);
  const taste = await app.get('/api/taste');
  assert.deepEqual([taste.weights.natur, taste.saved, taste.recent, taste.restEvery, taste.unseen], [3, [], [], 8, 1]);
  assert.deepEqual([taste.disabledTopics, taste.disabledPuzzles], [[], []]);
});

test('Hintergrund wird einmal geladen und gespeichert, Ausfälle nicht', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = tempDatabase(t);
  const id = addCard(db);
  db.prepare("UPDATE cards SET source_url = 'https://de.wikipedia.org/wiki/Altausseer_See' WHERE id = ?").run(id);
  let calls = 0;
  const app = await start(t, db, {
    loadContext: async (title) => {
      if (++calls === 1) throw new HttpError('https://de.wikipedia.org/', 429);
      return [`Mehr über ${title}.`];
    },
  });
  assert.equal((await fetch(`${app.url}/api/cards/${id}/context`)).status, 503);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual((await app.get(`/api/cards/${id}/context`)).paragraphs, ['Mehr über Altausseer See.']);
  }
  assert.equal(calls, 2);
  assert.equal((await fetch(`${app.url}/api/cards/${addCard(db)}/context`)).status, 404);
});

test('Abgeschaltete Kategorien erscheinen nicht, auch nicht als Rätsel', async (t) => {
  const db = tempDatabase(t);
  for (const topic of TOPICS) {
    for (let i = 0; i < 4; i++) {
      addCard(db, { topic });
      addCard(db, { topic, kind: 'quiz' });
    }
  }
  let changes = 0;
  const app = await start(t, db, { onTopicsChange: () => changes++ });
  await app.post('/api/settings', { disabledTopics: ['tech', 'geo', 'gesch'] });
  assert.equal(changes, 1);
  const { cards } = await app.get('/api/feed?count=20');
  assert.equal(cards.length, 16);
  assert.deepEqual([...new Set(cards.map(({ topic }) => topic))].sort(), ['it', 'natur']);

  assert.equal((await app.post('/api/settings', { disabledTopics: Object.keys(ALL_TOPICS) })).status, 400);
  assert.equal((await app.post('/api/settings', { disabledTopics: ['gibtsnicht'] })).status, 400);
  assert.deepEqual((await app.get('/api/taste')).disabledTopics, ['tech', 'geo', 'gesch']);
});

test('Rätselarten lassen sich einzeln abschalten, danach kommen eben Fakten', async (t) => {
  const db = tempDatabase(t);
  for (let i = 0; i < 20; i++) addCard(db);
  const add = db.prepare(`INSERT INTO cards (source_key, topic, kind, title, text, puzzle, source_name, source_url)
    VALUES (?, 'it', 'quiz', 'Rätsel', 'Text', '{"answer":1}', 'Quelle', 'https://example.org/')`);
  for (const type of ['hex', 'capital']) for (let i = 0; i < 5; i++) add.run(`wikidata:${type}:${i}`);
  const app = await start(t, db);
  const types = async () => {
    const { cards } = await app.get('/api/feed?count=12');
    assert.equal(cards.length, 12);
    return [...new Set(cards.filter(({ kind }) => kind !== 'fact').map(({ id }) =>
      puzzleType(db.prepare('SELECT source_key AS key FROM cards WHERE id = ?').get(id).key)))];
  };
  await app.post('/api/settings', { disabledPuzzles: ['zahlen'] });
  assert.deepEqual(await types(), ['capital']);
  await app.post('/api/settings', { disabledPuzzles: Object.keys(PUZZLE_KINDS) });
  assert.deepEqual(await types(), []);
  assert.equal((await app.post('/api/settings', { disabledPuzzles: ['constructor'] })).status, 400);
});

test('Profile haben eigene Verläufe, Bewertungen und Einstellungen', async (t) => {
  const db = tempDatabase(t);
  const [first, second] = [addCard(db), addCard(db)];
  const app = await start(t, db);
  await app.post(`/api/cards/${first}`, { seen: true, opinion: 'like', saved: true });
  await app.post('/api/settings', { restEvery: 5, disabledTopics: ['sport'] });

  const { id } = await (await app.post('/api/profiles', { name: '  Anna ' })).json();
  assert.deepEqual((await app.get('/api/profiles')).profiles.map(({ name }) => name), ['Profil 1', 'Anna']);
  assert.equal((await fetch(`${app.url}/api/taste`)).status, 400, 'Gerät muss sich entscheiden');

  app.headers['X-Profile'] = String(id);
  let taste = await app.get('/api/taste');
  assert.deepEqual([taste.weights.natur, taste.saved, taste.recent, taste.restEvery, taste.disabledTopics, taste.unseen], [3, [], [], 8, [], 2]);
  await app.post(`/api/cards/${second}`, { seen: true });
  assert.deepEqual((await app.get('/api/feed')).cards.map((card) => [card.id, card.opinion, card.saved]), [[first, null, false]]);
  await app.post('/api/reset', {});

  app.headers['X-Profile'] = '1';
  taste = await app.get('/api/taste');
  assert.deepEqual([taste.weights.natur, taste.saved.length, taste.restEvery, taste.disabledTopics, taste.unseen], [5, 1, 5, ['sport'], 1]);
  assert.deepEqual((await app.get('/api/feed')).cards.map((card) => card.id), [second]);
});

test('Profile umbenennen und löschen, das letzte bleibt', async (t) => {
  const db = tempDatabase(t);
  const card = addCard(db);
  const app = await start(t, db);
  assert.equal((await app.post('/api/profiles/1/delete', {})).status, 400);
  assert.equal((await app.post('/api/profiles', { name: 'profil 1' })).status, 400);
  assert.equal((await app.post('/api/profiles', { name: ' ' })).status, 400);
  assert.equal((await app.post('/api/profiles', { name: 'x'.repeat(31) })).status, 400);
  assert.equal((await app.post('/api/profiles', {})).status, 400);
  assert.equal((await app.post('/api/profiles/1', { name: 'Ben' })).status, 200);
  await app.post(`/api/cards/${card}`, { saved: true });
  const { id } = await (await app.post('/api/profiles', { name: 'Anna' })).json();
  assert.equal((await app.post('/api/profiles/1/delete', {})).status, 200);
  assert.equal((await app.post('/api/profiles/1/delete', {})).status, 400);
  assert.deepEqual((await app.get('/api/profiles')).profiles, [{ id, name: 'Anna' }]);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM card_states').get().count, 0);
});

test('Videos kommen nur ab und zu, im Wechsel der Quellen, und sind abschaltbar', async (t) => {
  const db = tempDatabase(t);
  for (let i = 0; i < 40; i++) {
    addCard(db);
    addCard(db, { kind: 'quiz' });
    addCard(db, { video: { source: 'terrax', files: [], about: 'Vulkan' } });
    if (i < 10) addCard(db, { video: { source: ['planet', 'kurzgesagt'][i % 2], youtube: 'x' } });
  }
  const sources = pickCards(db, 1, { count: 48, random: seededRandom() }).map(({ video }) => video && JSON.parse(video).source);
  assert.deepEqual(sources.flatMap((source, index) => (source ? [index] : [])), [5, 17, 29, 41]);
  assert.equal(new Set(sources.filter(Boolean).slice(0, 3)).size, 3);

  const app = await start(t, db);
  const [video] = (await app.get('/api/feed?count=1&position=5')).cards;
  assert.equal(video.kind, 'video');
  assert.equal(video.hasContext, video.video.source === 'terrax');
  await app.post('/api/settings', { disabledVideos: ['terrax', 'planet'] });
  assert.deepEqual((await app.get('/api/taste')).disabledVideos, ['terrax', 'planet']);
  assert.equal((await app.get('/api/feed?count=1&position=5')).cards[0].video.source, 'kurzgesagt');
  await app.post('/api/settings', { disabledVideos: ['terrax', 'planet', 'kurzgesagt'] });
  assert.equal((await app.get('/api/feed?count=1&position=5')).cards[0].kind, 'fact');
  assert.equal((await app.post('/api/settings', { disabledVideos: ['toString'] })).status, 400);
  const { headers } = await fetch(app.url);
  assert.match(headers.get('content-security-policy'), /media-src https:\/\/upload\.wikimedia\.org /);
  assert.equal(headers.get('referrer-policy'), 'no-referrer');
});
