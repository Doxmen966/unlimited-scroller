import { PUZZLE_KINDS, TOPICS as TOPIC_LIST, VIDEO_SOURCES } from '../public/topics.js';

export const TOPICS = Object.keys(TOPIC_LIST);

const REST_EVERY = 8;

export const listProfiles = (db) => db.prepare('SELECT id, name FROM profiles ORDER BY id').all();

const read = (db, profile, key) =>
  db.prepare('SELECT value FROM profile_settings WHERE profile_id = ? AND key = ?').get(profile, key)?.value;

export function saveSetting(db, profile, key, value) {
  db.prepare(
    `INSERT INTO profile_settings (profile_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT (profile_id, key) DO UPDATE SET value = excluded.value`,
  ).run(profile, key, JSON.stringify(value));
}

export const restEvery = (db, profile) => JSON.parse(read(db, profile, 'rest_every') ?? REST_EVERY);

/** Abgeschaltete Kategorien. Gespeichert wird, was aus ist, damit neue von selbst erscheinen. */
export const disabledTopics = (db, profile) =>
  JSON.parse(read(db, profile, 'disabled_topics') ?? '[]').filter((topic) => TOPICS.includes(topic));

/** Abgeschaltete Rätselgruppen, etwa „logik“. */
export const disabledPuzzles = (db, profile) =>
  JSON.parse(read(db, profile, 'disabled_puzzles') ?? '[]').filter((kind) => Object.hasOwn(PUZZLE_KINDS, kind));

/** Abgeschaltete Videoquellen, etwa „terrax“. */
export const disabledVideos = (db, profile) =>
  JSON.parse(read(db, profile, 'disabled_videos') ?? '[]').filter((source) => Object.hasOwn(VIDEO_SOURCES, source));

export function enabledTopics(db, profile) {
  const disabled = disabledTopics(db, profile);
  return TOPICS.filter((topic) => !disabled.includes(topic));
}
