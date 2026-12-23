import { PUZZLE_KINDS, VIDEO_SOURCES } from '../public/topics.js';
import { TOPICS, disabledPuzzles, disabledVideos, enabledTopics } from './profiles.js';

// Jede vierte Karte ist ein Rätsel, etwa jede fünfte ignoriert die Likes.
const PUZZLE_EVERY = 4;
const EXPLORE_CHANCE = 0.2;
// Nur ab und zu ein Video, nie anstelle eines Rätsels.
const VIDEO_EVERY = 12;
const VIDEO_AT = 5;

// So viele andere Rätselarten liegen mindestens zwischen zwei gleichen.
const PUZZLE_TYPE_GAP = 4;
const VIDEO_TYPE_GAP = 2;

/** Rätselart aus dem Schlüssel, etwa „capital“ aus „wikidata:capital:Q183“. */
export const puzzleType = (sourceKey) => sourceKey.replace(/^wikidata:/, '').split(':')[0];
export const PUZZLE_TYPE_SQL = `substr(replace(source_key, 'wikidata:', ''), 1,
  instr(replace(source_key, 'wikidata:', ''), ':') - 1)`;

/** YouTube zählt als eine Art, sonst gingen die Videos zum direkten Abspielen unter. */
const videoType = (source) => (VIDEO_SOURCES[source]?.channel ? 'youtube' : source);

const formOf = ({ kind, source }) => (source ? 'video' : kind === 'fact' ? 'fact' : 'puzzle');

function formAt(position) {
  if (position % VIDEO_EVERY === VIDEO_AT) return 'video';
  return position % PUZZLE_EVERY === PUZZLE_EVERY - 1 ? 'puzzle' : 'fact';
}

/** Nimmt eine Art, die zuletzt nicht dran war, sonst die, die am längsten zurückliegt. */
function pickType(types, recent, random) {
  const fresh = types.filter((type) => !recent.includes(type));
  if (fresh.length) return fresh[Math.floor(random() * fresh.length)];
  return types.toSorted((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b))[0];
}

// Startgewicht 3, +2 je „Gefällt mir“, -1 je „Weniger“. Kein Thema fällt ganz weg.
export function topicWeights(db, profile) {
  const weights = Object.fromEntries(TOPICS.map((topic) => [topic, 3]));
  const rows = db.prepare(
    `SELECT topic, SUM(opinion = 'like') AS likes, SUM(opinion = 'less') AS less
     FROM card_states JOIN cards ON cards.id = card_id
     WHERE profile_id = ? AND opinion IS NOT NULL GROUP BY topic`,
  ).all(profile);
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
 * Wählt Karten aus, die dieses Profil noch nicht gesehen hat. `position` ist die Zahl der Karten, die der
 * Feed schon enthält, `exclude` deren Ids, soweit sie noch ungesehen sind.
 */
export function pickCards(db, profile, { count, position = 0, exclude = [], lastTopic, random = Math.random }) {
  const weights = topicWeights(db, profile);
  const taken = new Set(exclude);
  const enabled = enabledTopics(db, profile);
  const hiddenTypes = new Set(disabledPuzzles(db, profile).flatMap((kind) => PUZZLE_KINDS[kind].types));
  const hiddenVideos = disabledVideos(db, profile);
  const available = db.prepare(
    `SELECT id, topic, kind, source_key, json_extract(video, '$.source') AS source FROM cards
     LEFT JOIN card_states ON card_id = id AND profile_id = ?
     WHERE seen_at IS NULL AND COALESCE(reported, 0) = 0`,
  ).all(profile).filter((card) => enabled.includes(card.topic)
    && (card.kind === 'fact' || !hiddenTypes.has(puzzleType(card.source_key)))
    && !hiddenVideos.includes(card.source));
  // Zuletzt gezeigte Arten, die schon geladenen Karten eingeschlossen.
  const recentPuzzles = [
    ...db.prepare(
      `SELECT source_key FROM card_states JOIN cards ON cards.id = card_id
       WHERE profile_id = ? AND kind <> 'fact' AND seen_at IS NOT NULL ORDER BY seen_at DESC LIMIT ?`,
    ).all(profile, PUZZLE_TYPE_GAP).reverse(),
    ...available.filter(({ id, kind }) => kind !== 'fact' && taken.has(id)),
  ].map((card) => puzzleType(card.source_key));
  const recentVideos = [
    ...db.prepare(
      `SELECT json_extract(video, '$.source') AS source FROM card_states JOIN cards ON cards.id = card_id
       WHERE profile_id = ? AND video IS NOT NULL AND seen_at IS NOT NULL ORDER BY seen_at DESC LIMIT ?`,
    ).all(profile, VIDEO_TYPE_GAP).reverse(),
    ...available.filter(({ id, source }) => source && taken.has(id)),
  ].map(({ source }) => videoType(source));
  const load = db.prepare(
    `SELECT cards.*, opinion, saved FROM cards
     LEFT JOIN card_states ON card_id = id AND profile_id = ? WHERE id = ?`,
  );

  const picked = [];
  let previous = lastTopic;
  while (picked.length < count) {
    let pool = available.filter((card) => !taken.has(card.id));
    if (!pool.length) break;

    const forms = Map.groupBy(pool, formOf);
    const form = [formAt(position + picked.length), 'fact', 'puzzle', 'video'].find((name) => forms.has(name));
    pool = forms.get(form);
    if (form !== 'fact') {
      const [typeOf, recent, gap] = form === 'puzzle'
        ? [(card) => puzzleType(card.source_key), recentPuzzles, PUZZLE_TYPE_GAP]
        : [(card) => videoType(card.source), recentVideos, VIDEO_TYPE_GAP];
      const groups = Map.groupBy(pool, typeOf);
      const type = pickType([...groups.keys()], recent.slice(-gap), random);
      recent.push(type);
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
    picked.push(load.get(profile, id));
  }
  return picked;
}
