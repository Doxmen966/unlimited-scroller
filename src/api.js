import { pickCards, topicWeights } from './feed.js';

const REST_CHOICES = [0, 5, 8, 15];
const DEFAULT_REST = 8;

export class BadRequest extends Error {}

const publicCard = (row) => ({
  id: row.id,
  topic: row.topic,
  kind: row.kind,
  title: row.title,
  text: row.text,
  puzzle: row.puzzle && JSON.parse(row.puzzle),
  image: row.image_url ? `/api/images/${row.id}` : null,
  credit: row.credit,
  licenseUrl: row.license_url,
  eventDate: row.event_date,
  sourceName: row.source_name,
  sourceUrl: row.source_url,
  opinion: row.opinion,
  saved: Boolean(row.saved),
});

const integer = (value, { min, max, fallback }) => {
  const number = Number(value ?? fallback);
  if (!Number.isInteger(number)) throw new BadRequest('Ganze Zahl erwartet');
  return Math.min(max, Math.max(min, number));
};

export function createApi(db) {
  const setting = db.prepare('SELECT value FROM meta WHERE key = ?');
  const saveSetting = db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  );
  const countUnseen = db.prepare(
    'SELECT COUNT(*) AS count FROM cards WHERE seen_at IS NULL AND reported = 0',
  );
  const updates = {
    seen: db.prepare(
      "UPDATE cards SET seen_at = COALESCE(seen_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) WHERE id = ?",
    ),
    opinion: db.prepare('UPDATE cards SET opinion = ? WHERE id = ?'),
    saved: db.prepare('UPDATE cards SET saved = ? WHERE id = ?'),
    reported: db.prepare('UPDATE cards SET reported = ? WHERE id = ?'),
  };
  const exists = db.prepare('SELECT 1 FROM cards WHERE id = ?');

  return {
    feed(query) {
      const exclude = (query.get('exclude') ?? '').split(',').filter(Boolean).map(Number);
      const cards = pickCards(db, {
        count: integer(query.get('count'), { min: 1, max: 20, fallback: 5 }),
        position: integer(query.get('position'), { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 }),
        lastTopic: query.get('last'),
        exclude,
      });
      return { cards: cards.map(publicCard) };
    },

    taste() {
      return {
        weights: topicWeights(db),
        saved: db.prepare(
          'SELECT id, title, source_url AS sourceUrl FROM cards WHERE saved = 1 AND reported = 0 ORDER BY id DESC',
        ).all(),
        restEvery: Number(setting.get('rest_every')?.value ?? DEFAULT_REST),
        unseen: countUnseen.get().count,
      };
    },

    updateCard(id, body) {
      if (!exists.get(id)) return null;
      if (body.seen === true) updates.seen.run(id);
      if ('opinion' in body) {
        if (![null, 'like', 'less'].includes(body.opinion)) throw new BadRequest('Unbekannte Bewertung');
        updates.opinion.run(body.opinion, id);
      }
      for (const field of ['saved', 'reported']) {
        if (!(field in body)) continue;
        if (typeof body[field] !== 'boolean') throw new BadRequest(`${field} muss true oder false sein`);
        updates[field].run(Number(body[field]), id);
      }
      return { ok: true };
    },

    updateSettings(body) {
      if (!REST_CHOICES.includes(body.restEvery)) throw new BadRequest('Unbekannter Pausenabstand');
      saveSetting.run('rest_every', String(body.restEvery));
      return { ok: true };
    },

    resetTaste() {
      db.exec('UPDATE cards SET opinion = NULL WHERE opinion IS NOT NULL');
      return { ok: true };
    },
  };
}
