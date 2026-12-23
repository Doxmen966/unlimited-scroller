import { openDatabase } from './database.js';
import { createHttp } from './http.js';
import { createImages } from './images.js';
import { createRefill } from './refill.js';
import { createApp } from './server.js';
import { createNews } from './sources/news.js';
import { createVideos } from './sources/videos.js';
import { createWikidata } from './sources/wikidata.js';
import { createWikipedia } from './sources/wikipedia.js';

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

// Wikimedia bittet Programme um eine Kontaktangabe. Sie ist freiwillig, weil sie
// bei jeder Anfrage mitgeschickt wird.
const contact = process.env.CONTACT?.trim();
const http = createHttp({
  userAgent: `unlimited-scroller/${version} (${contact || 'private self-hosted feed reader'})`,
});
const images = createImages({ db, dataDir, fetchBytes: http.bytes });
const wikipedia = createWikipedia(http);
const refill = createRefill({
  db, wikipedia, wikidata: createWikidata(http, wikipedia),
  sources: [...createVideos(http, wikipedia), ...createNews(http)], afterRun: images.maintain,
});

const server = createApp({
  db, version, getImage: images.getImage, loadContext: wikipedia.context, onTopicsChange: refill.run,
});
const stopRefill = refill.start();
server.listen(port, () => console.log(`Unlimited Scroller ${version} läuft auf Port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    stopRefill();
    server.close(() => {
      db.close();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
