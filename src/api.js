import { PUZZLE_KINDS } from '../public/topics.js';
import { TOPICS, disabledPuzzles, disabledTopics, pickCards, topicWeights } from './feed.js';

const REST_CHOICES = [0, 5, 8, 15];
const DEFAULT_REST = 8;

export class BadRequest extends Error {}

const WIKIPEDIA = 'https://de.wikipedia.org/wiki/';

/** Artikel, aus dem der Hintergrund zu einer Karte stammt. */
function contextTitle(row) {
  if (row.puzzle) return JSON.parse(row.puzzle).about ?? null;
  if (!row.source_url?.startsWith(WIKIPEDIA)) return null;
  return decodeURIComponent(row.source_url.slice(WIKIPEDIA.length)).replaceAll('_', ' ');
}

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
  hasContext: contextTitle(row) !== null,
});

const integer = (value, { min, max, fallback }) => {
  const number = Number(value ?? fallback);
  if (!Number.isInteger(number)) throw new BadRequest('Ganze Zahl erwartet');
  return Math.min(max, Math.max(min, number));
};

export function createApi(db, loadContext, onTopicsChange) {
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
        disabledTopics: disabledTopics(db),
        disabledPuzzles: disabledPuzzles(db),
        saved: db.prepare(
          'SELECT id, title, source_url AS sourceUrl FROM cards WHERE saved = 1 AND reported = 0 ORDER BY id DESC',
        ).all(),
        recent: db.prepare(
          `SELECT id, title, source_url AS sourceUrl FROM cards
           WHERE seen_at IS NOT NULL AND reported = 0 AND kind = 'fact' ORDER BY seen_at DESC, id DESC LIMIT 30`,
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

    async context(id) {
      const card = db.prepare('SELECT * FROM cards WHERE id = ?').get(id);
      const title = card && contextTitle(card);
      if (!title) return null;
      const stored = card.context && JSON.parse(card.context);
      const paragraphs = stored ?? await loadContext(title, {
        shown: card.puzzle ? '' : card.text, eventDate: card.event_date ?? undefined,
      });
      if (!stored) db.prepare('UPDATE cards SET context = ? WHERE id = ?').run(JSON.stringify(paragraphs), id);
      return { title, url: WIKIPEDIA + encodeURIComponent(title.replaceAll(' ', '_')), paragraphs };
    },

    /** Macht alle gesehenen Karten wieder verfügbar. Bewertungen und Gemerktes bleiben. */
    restart() {
      db.exec('UPDATE cards SET seen_at = NULL WHERE seen_at IS NOT NULL');
      return { ok: true };
    },

    /** Stellt den Zustand wie nach der Installation her, behält aber den Kartenvorrat. */
    resetAll() {
      db.exec(`UPDATE cards SET seen_at = NULL, opinion = NULL, saved = 0, reported = 0;
               DELETE FROM meta WHERE key IN ('rest_every', 'disabled_topics', 'disabled_puzzles');`);
      return { ok: true };
    },

    updateSettings(body) {
      const { restEvery, disabledTopics: disabled, disabledPuzzles: puzzles } = body;
      if (restEvery !== undefined && !REST_CHOICES.includes(restEvery)) throw new BadRequest('Unbekannter Pausenabstand');
      if (disabled !== undefined) {
        if (!Array.isArray(disabled) || !disabled.every((topic) => TOPICS.includes(topic))) {
          throw new BadRequest('Unbekannte Kategorie');
        }
        if (TOPICS.every((topic) => disabled.includes(topic))) throw new BadRequest('Eine Kategorie muss an bleiben');
      }
      if (puzzles !== undefined && !(Array.isArray(puzzles) && puzzles.every((kind) => Object.hasOwn(PUZZLE_KINDS, kind)))) {
        throw new BadRequest('Unbekannte Rätselart');
      }
      if (restEvery !== undefined) saveSetting.run('rest_every', String(restEvery));
      if (puzzles !== undefined) saveSetting.run('disabled_puzzles', JSON.stringify(puzzles));
      if (disabled !== undefined) {
        saveSetting.run('disabled_topics', JSON.stringify(disabled));
        onTopicsChange();
      }
      return { ok: true };
    },

    resetTaste() {
      db.exec('UPDATE cards SET opinion = NULL WHERE opinion IS NOT NULL');
      return { ok: true };
    },
  };
}
