import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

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
];

export function openDatabase(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'scroller.db'));
  try {
    // Bewusst kein WAL: Unraid legt appdata oft über ein FUSE-Dateisystem ab,
    // auf dem der gemeinsame WAL-Speicher unzuverlässig ist.
    db.exec('PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON;');
    migrate(db);
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

function migrate(db) {
  const { user_version: current } = db.prepare('PRAGMA user_version').get();
  if (current > migrations.length) {
    throw new Error(
      `Die Daten stammen aus einer neueren App-Version (Schema ${current}, bekannt bis ${migrations.length}).`,
    );
  }
  for (let version = current; version < migrations.length; version++) {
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
