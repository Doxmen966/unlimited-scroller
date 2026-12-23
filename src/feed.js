import { PUZZLE_KINDS, TOPICS as TOPIC_LIST } from '../public/topics.js';

export const TOPICS = Object.keys(TOPIC_LIST);

/** Abgeschaltete Kategorien. Gespeichert wird, was aus ist, damit neue von selbst erscheinen. */
export function disabledTopics(db) {
  const row = db.prepare("SELECT value FROM meta WHERE key = 'disabled_topics'").get();
  return row ? JSON.parse(row.value).filter((topic) => TOPICS.includes(topic)) : [];
}

/** Abgeschaltete Rätselgruppen, etwa „logik“. */
export function disabledPuzzles(db) {
  const row = db.prepare("SELECT value FROM meta WHERE key = 'disabled_puzzles'").get();
  return row ? JSON.parse(row.value).filter((kind) => kind in PUZZLE_KINDS) : [];
}

export function enabledTopics(db) {
  const disabled = disabledTopics(db);
  return TOPICS.filter((topic) => !disabled.includes(topic));
}

// Jede vierte Karte ist ein Rätsel, etwa jede fünfte ignoriert die Likes.
const PUZZLE_EVERY = 4;
const EXPLORE_CHANCE = 0.2;

// So viele andere Rätselarten liegen mindestens zwischen zwei gleichen.
const PUZZLE_TYPE_GAP = 4;

/** Rätselart aus dem Schlüssel, etwa „capital“ aus „wikidata:capital:Q183“. */
export const puzzleType = (sourceKey) => sourceKey.replace(/^wikidata:/, '').split(':')[0];
export const PUZZLE_TYPE_SQL = `substr(replace(source_key, 'wikidata:', ''), 1,
  instr(replace(source_key, 'wikidata:', ''), ':') - 1)`;

// Startgewicht 3, +2 je „Gefällt mir“, -1 je „Weniger“. Kein Thema fällt ganz weg.
export function topicWeights(db) {
  const weights = Object.fromEntries(TOPICS.map((topic) => [topic, 3]));
  const rows = db.prepare(
    `SELECT topic, SUM(opinion = 'like') AS likes, SUM(opinion = 'less') AS less
     FROM cards WHERE opinion IS NOT NULL GROUP BY topic`,
  ).all();
  for (const { topic, likes, less } of rows) {
    if (topic in weights) weights[topic] = Math.max(0.5, 3 + 2 * likes - less);
  }
  return weights;
}

function pickTopic(topics, weights, random) {
  const total = topics.reduce((sum, topic) => sum + weights[topic], 0);
  let rest = random() * total;
  for (const topic of topics) {
    rest -= weights[topic];
    if (rest < 0) return topic;
  }
  return topics.at(-1);
}

/**
 * Wählt ungesehene Karten aus. `position` ist die Zahl der Karten, die der
 * Feed schon enthält, `exclude` deren Ids, soweit sie noch ungesehen sind.
 */
export function pickCards(db, { count, position = 0, exclude = [], lastTopic, random = Math.random }) {
  const weights = topicWeights(db);
  const taken = new Set(exclude);
  const enabled = enabledTopics(db);
  const hiddenTypes = new Set(disabledPuzzles(db).flatMap((kind) => PUZZLE_KINDS[kind].types));
  const available = db.prepare(
    'SELECT id, topic, kind, source_key FROM cards WHERE seen_at IS NULL AND reported = 0',
  ).all().filter((card) => enabled.includes(card.topic)
    && (card.kind === 'fact' || !hiddenTypes.has(puzzleType(card.source_key))));
  // Zuletzt gezeigte Rätselarten, die schon geladenen Karten eingeschlossen.
  const recentTypes = [
    ...db.prepare(
      "SELECT source_key FROM cards WHERE kind <> 'fact' AND seen_at IS NOT NULL ORDER BY seen_at DESC LIMIT ?",
    ).all(PUZZLE_TYPE_GAP).reverse(),
    ...available.filter(({ id, kind }) => kind !== 'fact' && taken.has(id)),
  ].map((card) => puzzleType(card.source_key));
  const load = db.prepare('SELECT * FROM cards WHERE id = ?');

  const picked = [];
  let previous = lastTopic;
  while (picked.length < count) {
    let pool = available.filter((card) => !taken.has(card.id));
    if (!pool.length) break;

    const wantPuzzle = (position + picked.length) % PUZZLE_EVERY === PUZZLE_EVERY - 1;
    const sameKind = pool.filter((card) => (card.kind !== 'fact') === wantPuzzle);
    if (sameKind.length) pool = sameKind;
    if (pool.every(({ kind }) => kind !== 'fact')) {
      const groups = Map.groupBy(pool, (card) => puzzleType(card.source_key));
      const recent = recentTypes.slice(-PUZZLE_TYPE_GAP);
      const fresh = [...groups.keys()].filter((type) => !recent.includes(type));
      // Ist alles schon dran gewesen, kommt die Art, die am längsten zurückliegt.
      const type = fresh.length
        ? fresh[Math.floor(random() * fresh.length)]
        : [...groups.keys()].sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b))[0];
      recentTypes.push(type);
      pool = groups.get(type);
    }

    // Abwechslung: meist nicht zweimal dasselbe Thema hintereinander.
    const others = pool.filter((card) => card.topic !== previous);
    if (others.length && random() < 0.6) pool = others;

    const topics = [...new Set(pool.map((card) => card.topic))];
    const topic = random() < EXPLORE_CHANCE
      ? topics[Math.floor(random() * topics.length)]
      : pickTopic(topics, weights, random);
    const candidates = pool.filter((card) => card.topic === topic);
    const { id } = candidates[Math.floor(random() * candidates.length)];

    taken.add(id);
    previous = topic;
    picked.push(load.get(id));
  }
  return picked;
}
