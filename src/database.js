import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// So lange wartet ein Schreibvorgang, wenn etwa eine Sicherung die Datenbank gerade liest.
// Unter den 5 Sekunden der Statusprüfung im Dockerfile, denn währenddessen steht der Server still.
const BUSY_TIMEOUT_MS = 3000;

// Jeder Eintrag hebt das Schema um eine Version an. Bereits veröffentlichte
// Einträge nie ändern, sondern unten einen neuen anhängen: So übernimmt ein
// Update die vorhandenen Daten.
const migrations = [
  `CREATE TABLE meta (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   ) STRICT;
   INSERT INTO meta (key, value)
   VALUES ('created_at', strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));`,

  `CREATE TABLE cards (
     id INTEGER PRIMARY KEY,
     -- Eindeutig je Quelle, z. B. "dewiki:12345". Verhindert doppelte Karten.
     source_key TEXT NOT NULL UNIQUE,
     topic TEXT NOT NULL CHECK (topic IN ('natur', 'tech', 'it', 'geo', 'gesch')),
     kind TEXT NOT NULL CHECK (kind IN ('fact', 'quiz', 'guess', 'bits')),
     title TEXT NOT NULL,
     text TEXT NOT NULL,
     puzzle TEXT,
     image_url TEXT,
     credit TEXT,
     license_url TEXT,
     event_date TEXT,
     source_name TEXT,
     source_url TEXT,
     added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
     seen_at TEXT,
     opinion TEXT CHECK (opinion IN ('like', 'less')),
     saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0, 1)),
     reported INTEGER NOT NULL DEFAULT 0 CHECK (reported IN (0, 1)),
     -- Nur Rechenrätsel kommen ohne Quelle aus, jeder Fakt braucht eine.
     CHECK (kind = 'bits' OR (source_name IS NOT NULL AND source_url IS NOT NULL))
   ) STRICT;
   CREATE INDEX cards_unseen ON cards (topic, kind) WHERE seen_at IS NULL AND reported = 0;

   -- Vorgemerkte Artikel, aus denen nach und nach Karten werden.
   CREATE TABLE candidates (
     key TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     topic TEXT,
     teaser TEXT,
     event_date TEXT,
     used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1))
   ) STRICT;
   CREATE INDEX candidates_open ON candidates (topic) WHERE used = 0;`,

  // Nachgeladener Hintergrundtext, damit er beim zweiten Öffnen sofort da ist.
  `ALTER TABLE cards ADD COLUMN context TEXT;`,

  // Neue Kategorien sollen ohne Umbau möglich sein, daher fällt die feste Themenliste weg.
  // SQLite kann eine Bedingung nicht entfernen, also die Tabelle neu anlegen.
  `CREATE TABLE cards_new (
     id INTEGER PRIMARY KEY,
     source_key TEXT NOT NULL UNIQUE,
     topic TEXT NOT NULL,
     kind TEXT NOT NULL CHECK (kind IN ('fact', 'quiz', 'guess', 'bits')),
     title TEXT NOT NULL,
     text TEXT NOT NULL,
     puzzle TEXT,
     image_url TEXT,
     credit TEXT,
     license_url TEXT,
     event_date TEXT,
     source_name TEXT,
     source_url TEXT,
     added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
     seen_at TEXT,
     opinion TEXT CHECK (opinion IN ('like', 'less')),
     saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0, 1)),
     reported INTEGER NOT NULL DEFAULT 0 CHECK (reported IN (0, 1)),
     context TEXT,
     CHECK (kind = 'bits' OR (source_name IS NOT NULL AND source_url IS NOT NULL))
   ) STRICT;
   INSERT INTO cards_new (id, source_key, topic, kind, title, text, puzzle, image_url, credit, license_url,
     event_date, source_name, source_url, added_at, seen_at, opinion, saved, reported, context)
   SELECT id, source_key, topic, kind, title, text, puzzle, image_url, credit, license_url,
     event_date, source_name, source_url, added_at, seen_at, opinion, saved, reported, context FROM cards;
   DROP TABLE cards;
   ALTER TABLE cards_new RENAME TO cards;
   CREATE INDEX cards_unseen ON cards (topic, kind) WHERE seen_at IS NULL AND reported = 0;`,

  // Viele neue Kategorien: Alle Listen neu laden, damit sich die Themen feiner verteilen,
  // und Beiträge noch einmal prüfen, die bisher zu keiner Kategorie passten.
  `DELETE FROM meta WHERE key = 'lists_at' OR key GLOB 'notable_at_*';
   UPDATE cards SET topic = 'mathe' WHERE source_key GLOB 'wikidata:sequence:*';
   UPDATE cards SET topic = 'weltraum' WHERE source_key GLOB 'wikidata:launch:*' OR source_key GLOB 'wikidata:launches:*';
   UPDATE candidates SET used = 0 WHERE topic IS NULL AND event_date IS NULL
     AND teaser NOT IN (SELECT title FROM cards);`,

  // Profile: Gesehenes, Bewertungen und Einstellungen gehören jetzt einer Person.
  // Was bisher gespeichert war, übernimmt das erste Profil.
  `CREATE TABLE profiles (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL COLLATE NOCASE UNIQUE
   ) STRICT;
   INSERT INTO profiles (name) VALUES ('Profil 1');

   CREATE TABLE profile_settings (
     profile_id INTEGER NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
     key TEXT NOT NULL,
     value TEXT NOT NULL,
     PRIMARY KEY (profile_id, key)
   ) STRICT, WITHOUT ROWID;
   INSERT INTO profile_settings (profile_id, key, value)
   SELECT 1, key, value FROM meta WHERE key IN ('rest_every', 'disabled_topics', 'disabled_puzzles');
   DELETE FROM meta WHERE key IN ('rest_every', 'disabled_topics', 'disabled_puzzles');

   CREATE TABLE card_states (
     profile_id INTEGER NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
     card_id INTEGER NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
     seen_at TEXT,
     opinion TEXT CHECK (opinion IN ('like', 'less')),
     saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0, 1)),
     reported INTEGER NOT NULL DEFAULT 0 CHECK (reported IN (0, 1)),
     PRIMARY KEY (profile_id, card_id)
   ) STRICT, WITHOUT ROWID;
   INSERT INTO card_states (profile_id, card_id, seen_at, opinion, saved, reported)
   SELECT 1, id, seen_at, opinion, saved, reported FROM cards
   WHERE seen_at IS NOT NULL OR opinion IS NOT NULL OR saved = 1 OR reported = 1;
   CREATE INDEX card_states_card ON card_states (card_id);

   DROP INDEX cards_unseen;
   ALTER TABLE cards DROP COLUMN seen_at;
   ALTER TABLE cards DROP COLUMN opinion;
   ALTER TABLE cards DROP COLUMN saved;
   ALTER TABLE cards DROP COLUMN reported;
   CREATE INDEX cards_topic ON cards (topic, kind);`,

  // Bilder nachtragen, die bisher als zu klein galten oder nur in Wikidata stehen, und
  // Erklärungen zur Auflösung eines Rätsels. Die Länder brauchen dafür den Artikel ihrer Hauptstadt.
  `ALTER TABLE cards ADD COLUMN image_checked INTEGER NOT NULL DEFAULT 0 CHECK (image_checked IN (0, 1));
   ALTER TABLE cards ADD COLUMN explanation TEXT;
   DELETE FROM meta WHERE key = 'facts_at_states';`,

  // Videos und Meldungen sind Fakten aus einer abschaltbaren Quelle, Videos mit Angaben zum Abspielen.
  `ALTER TABLE cards ADD COLUMN source TEXT;
   ALTER TABLE cards ADD COLUMN video TEXT;
   ALTER TABLE cards ADD COLUMN published TEXT;`,
];

export function openDatabase(dataDir, version = migrations.length) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'scroller.db'), { timeout: BUSY_TIMEOUT_MS });
  try {
    // Bewusst kein WAL: Unraid legt appdata oft über ein FUSE-Dateisystem ab,
    // auf dem der gemeinsame WAL-Speicher unzuverlässig ist.
    db.exec('PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON;');
    migrate(db, version);
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

function migrate(db, target) {
  const { user_version: current } = db.prepare('PRAGMA user_version').get();
  if (current > migrations.length) {
    throw new Error(
      `Die Daten stammen aus einer neueren App-Version (Schema ${current}, bekannt bis ${migrations.length}).`,
    );
  }
  for (let version = current; version < target; version++) {
    db.exec('BEGIN');
    try {
      db.exec(migrations[version]);
      db.exec(`PRAGMA user_version = ${version + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}
