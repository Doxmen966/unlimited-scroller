import { PUZZLE_KINDS, SOURCES } from '../public/topics.js';
import { pickCards, topicWeights } from './feed.js';
import { articleTitle, articleUrl } from './sources/wikipedia.js';
import { TOPICS, disabledPuzzles, disabledTopics, disabledSources, listProfiles, restEvery, saveSetting } from './profiles.js';

const REST_CHOICES = [0, 5, 8, 15];
const MAX_NAME = 30;

export class BadRequest extends Error {}

/** Artikel, aus dem der Hintergrund zu einer Karte stammt. */
function contextTitle(row) {
  if (row.puzzle) return JSON.parse(row.puzzle).about ?? null;
  if (row.video) return JSON.parse(row.video).about ?? null;
  return articleTitle(row.source_url);
}

const explanationText = (row) => JSON.parse(row.explanation ?? '[]').map(({ text }) => text).join(' ');

const publicCard = (row) => ({
  id: row.id,
  topic: row.topic,
  kind: row.video ? 'video' : row.kind,
  title: row.title,
  text: row.text,
  puzzle: row.puzzle && JSON.parse(row.puzzle),
  video: row.video && JSON.parse(row.video),
  source: row.source,
  published: row.published,
  image: row.image_url ? `/api/images/${row.id}` : null,
  credit: row.credit,
  licenseUrl: row.license_url,
  // Zeichnungen, Karten und Logos würden beim Beschneiden unlesbar.
  drawing: /\.svg/i.test(row.image_url ?? ''),
  eventDate: row.event_date,
  sourceName: row.source_name,
  sourceUrl: row.source_url,
  opinion: row.opinion,
  saved: Boolean(row.saved),
  explanation: row.explanation ? JSON.parse(row.explanation) : [],
  hasContext: contextTitle(row) !== null,
});

const integer = (value, { min, max, fallback }) => {
  const number = Number(value ?? fallback);
  if (!Number.isInteger(number)) throw new BadRequest('Ganze Zahl erwartet');
  return Math.min(max, Math.max(min, number));
};

export function createApi(db, loadContext, onTopicsChange) {
  const now = "strftime('%Y-%m-%dT%H:%M:%SZ', 'now')";
  const upsert = (column, value, update = `excluded.${column}`) => db.prepare(
    `INSERT INTO card_states (${column}, profile_id, card_id) VALUES (${value}, ?, ?)
     ON CONFLICT (profile_id, card_id) DO UPDATE SET ${column} = ${update}`,
  );
  const updates = {
    seen: upsert('seen_at', now, 'COALESCE(seen_at, excluded.seen_at)'),
    opinion: upsert('opinion', '?'),
    saved: upsert('saved', '?'),
    reported: upsert('reported', '?'),
  };
  const exists = db.prepare('SELECT 1 FROM cards WHERE id = ?');

  function profileName(value) {
    const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    if (!name || name.length > MAX_NAME) throw new BadRequest(`Der Name braucht 1 bis ${MAX_NAME} Zeichen`);
    return name;
  }

  function uniqueName(work) {
    try {
      return work();
    } catch (error) {
      if (/UNIQUE constraint failed: profiles\.name/.test(error.message)) throw new BadRequest('Diesen Namen gibt es schon');
      throw error;
    }
  }

  return {
    /** Ohne Angabe gilt das einzige Profil. Gibt es mehrere, muss das Gerät eines nennen. */
    profileOf(header) {
      const profiles = listProfiles(db);
      const chosen = header === undefined && profiles.length === 1
        ? profiles[0] : profiles.find(({ id }) => String(id) === header);
      if (!chosen) throw new BadRequest('Unbekanntes Profil');
      return chosen.id;
    },

    profiles: () => ({ profiles: listProfiles(db) }),

    addProfile(body) {
      const name = profileName(body.name);
      const { lastInsertRowid } = uniqueName(() => db.prepare('INSERT INTO profiles (name) VALUES (?)').run(name));
      onTopicsChange();
      return { id: Number(lastInsertRowid) };
    },

    renameProfile(id, body) {
      const name = profileName(body.name);
      const { changes } = uniqueName(() => db.prepare('UPDATE profiles SET name = ? WHERE id = ?').run(name, id));
      return changes ? { ok: true } : null;
    },

    deleteProfile(id) {
      if (listProfiles(db).length === 1) throw new BadRequest('Das letzte Profil bleibt');
      return db.prepare('DELETE FROM profiles WHERE id = ?').run(id).changes ? { ok: true } : null;
    },

    feed(profile, query) {
      const exclude = (query.get('exclude') ?? '').split(',').filter(Boolean).map(Number);
      const cards = pickCards(db, profile, {
        count: integer(query.get('count'), { min: 1, max: 20, fallback: 5 }),
        position: integer(query.get('position'), { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 }),
        lastTopic: query.get('last'),
        exclude,
      });
      return { cards: cards.map(publicCard) };
    },

    taste(profile) {
      return {
        weights: topicWeights(db, profile),
        disabledTopics: disabledTopics(db, profile),
        disabledPuzzles: disabledPuzzles(db, profile),
        disabledSources: disabledSources(db, profile),
        saved: db.prepare(
          `SELECT id, title, source_url AS sourceUrl FROM card_states JOIN cards ON id = card_id
           WHERE profile_id = ? AND saved = 1 AND reported = 0 ORDER BY id DESC`,
        ).all(profile),
        recent: db.prepare(
          `SELECT id, title, source_url AS sourceUrl FROM card_states JOIN cards ON id = card_id
           WHERE profile_id = ? AND seen_at IS NOT NULL AND reported = 0 AND kind = 'fact'
           ORDER BY seen_at DESC, id DESC LIMIT 30`,
        ).all(profile),
        restEvery: restEvery(db, profile),
        unseen: db.prepare(
          `SELECT COUNT(*) AS count FROM cards LEFT JOIN card_states ON card_id = id AND profile_id = ?
           WHERE seen_at IS NULL AND COALESCE(reported, 0) = 0`,
        ).get(profile).count,
      };
    },

    updateCard(profile, id, body) {
      if (!exists.get(id)) return null;
      if (body.seen === true) updates.seen.run(profile, id);
      if ('opinion' in body) {
        if (![null, 'like', 'less'].includes(body.opinion)) throw new BadRequest('Unbekannte Bewertung');
        updates.opinion.run(body.opinion, profile, id);
      }
      for (const field of ['saved', 'reported']) {
        if (!(field in body)) continue;
        if (typeof body[field] !== 'boolean') throw new BadRequest(`${field} muss true oder false sein`);
        updates[field].run(Number(body[field]), profile, id);
      }
      return { ok: true };
    },

    async context(id) {
      const card = db.prepare('SELECT * FROM cards WHERE id = ?').get(id);
      const title = card && contextTitle(card);
      if (!title) return null;
      const stored = card.context && JSON.parse(card.context);
      const paragraphs = stored ?? await loadContext(title, {
        shown: card.puzzle ? explanationText(card) : card.text, eventDate: card.event_date ?? undefined,
      });
      if (!stored) db.prepare('UPDATE cards SET context = ? WHERE id = ?').run(JSON.stringify(paragraphs), id);
      return { title, url: articleUrl(title), paragraphs };
    },

    /** Macht alle gesehenen Karten wieder verfügbar. Bewertungen und Gemerktes bleiben. */
    restart(profile) {
      db.prepare('UPDATE card_states SET seen_at = NULL WHERE profile_id = ?').run(profile);
      return { ok: true };
    },

    /** Macht aus dem Profil ein frisch angelegtes. Der Kartenvorrat bleibt. */
    resetAll(profile) {
      db.prepare('DELETE FROM card_states WHERE profile_id = ?').run(profile);
      db.prepare('DELETE FROM profile_settings WHERE profile_id = ?').run(profile);
      onTopicsChange();
      return { ok: true };
    },

    updateSettings(profile, body) {
      const { restEvery: rest, disabledTopics: disabled, disabledPuzzles: puzzles, disabledSources: sources } = body;
      if (rest !== undefined && !REST_CHOICES.includes(rest)) throw new BadRequest('Unbekannter Pausenabstand');
      if (disabled !== undefined) {
        if (!Array.isArray(disabled) || !disabled.every((topic) => TOPICS.includes(topic))) {
          throw new BadRequest('Unbekannte Kategorie');
        }
        if (TOPICS.every((topic) => disabled.includes(topic))) throw new BadRequest('Eine Kategorie muss an bleiben');
      }
      const areKeysOf = (list, known) => Array.isArray(list) && list.every((key) => Object.hasOwn(known, key));
      if (puzzles !== undefined && !areKeysOf(puzzles, PUZZLE_KINDS)) throw new BadRequest('Unbekannte Rätselart');
      if (sources !== undefined && !areKeysOf(sources, SOURCES)) throw new BadRequest('Unbekannte Quelle');
      if (rest !== undefined) saveSetting(db, profile, 'rest_every', rest);
      if (puzzles !== undefined) saveSetting(db, profile, 'disabled_puzzles', puzzles);
      if (disabled !== undefined) {
        saveSetting(db, profile, 'disabled_topics', disabled);
      }
      if (sources !== undefined) saveSetting(db, profile, 'disabled_sources', sources);
      if (disabled !== undefined || sources !== undefined) onTopicsChange();
      return { ok: true };
    },

    resetTaste(profile) {
      db.prepare('UPDATE card_states SET opinion = NULL WHERE profile_id = ?').run(profile);
      return { ok: true };
    },
  };
}
