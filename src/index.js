import { openDatabase } from './database.js';
import { createApp } from './server.js';

const dataDir = process.env.DATA_DIR ?? './data';
const port = Number(process.env.PORT ?? 8080);
const version = process.env.APP_VERSION || 'dev';

let db;
try {
  db = openDatabase(dataDir);
} catch (error) {
  console.error(`Datenordner "${dataDir}" kann nicht verwendet werden: ${error.message}`);
  console.error(`Der Ordner muss für Benutzer ${process.getuid()}:${process.getgid()} beschreibbar sein.`);
  process.exit(1);
}

const server = createApp({ db, version });
server.listen(port, () => console.log(`Unlimited Scroller ${version} läuft auf Port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
