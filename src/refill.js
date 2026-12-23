import { PUZZLE_TYPE_SQL, enabledTopics, puzzleType } from './feed.js';
import { topicOfCategories } from './sources/topics.js';
import { PUZZLE_TYPES, makePuzzle } from './sources/wikidata.js';
import { BATCH_SIZE } from './sources/wikipedia.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const LIST_MAX_AGE = 30 * DAY_MS;
const RUN_EVERY_MS = 15 * 60 * 1000;
const RUN_SOON_MS = 2 * 60 * 1000;
const LOW_STOCK = 12; // je Kategorie

const PUZZLES_PER_TYPE = 6;
const FACT_STOCK = 200; // verteilt auf die eingeschalteten Kategorien
const TEASER_STOCK = 200; // noch ungeprüfte „Schon gewusst?“-Beiträge
const TEASER_CARDS = 150;
const BATCHES_PER_RUN = 12;
const FIRST_TEASER_MONTH = 2008 * 12;

const isoDay = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Hält den Vorrat an ungesehenen Karten aus festen Quellen aufgefüllt. */
export function createRefill({ db, wikipedia, wikidata, afterRun, now = () => new Date(), random = Math.random }) {
  const readMeta = db.prepare('SELECT value FROM meta WHERE key = ?');
  const writeMeta = db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  );
  const addCandidate = db.prepare(
    `INSERT INTO candidates (key, title, topic, teaser, event_date) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET teaser = COALESCE(teaser, excluded.teaser), topic = COALESCE(topic, excluded.topic)`,
  );
  const addCard = db.prepare(
    `INSERT INTO cards (source_key, topic, kind, title, text, puzzle, image_url, credit, license_url, event_date, source_name, source_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (source_key) DO NOTHING`,
  );
  const markUsed = db.prepare('UPDATE candidates SET used = 1 WHERE key = ?');
  const count = (sql, ...values) => db.prepare(sql).get(...values).count;

  const get = (key) => readMeta.get(key)?.value;
  const set = (key, value) => writeMeta.run(key, String(value));
  const isOlderThan = (key, age) => now().getTime() - Number(get(key) ?? 0) > age;

  function transaction(work) {
    db.exec('BEGIN');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const saveCard = (card) => addCard.run(
    card.sourceKey, card.topic, card.kind, card.title, card.text,
    card.puzzle ? JSON.stringify(card.puzzle) : null,
    card.imageUrl ?? null, card.credit ?? null, card.licenseUrl ?? null, card.eventDate ?? null,
    card.sourceName ?? null, card.sourceUrl ?? null,
  ).changes;

  const saveArticles = (articles) => transaction(() => {
    for (const { title, topic = null, teaser = null } of articles) {
      addCandidate.run(`artikel:${title}`, title, topic, teaser, null);
    }
  });

  async function updateLists() {
    if (!isOlderThan('lists_at', LIST_MAX_AGE)) return;
    saveArticles(await wikipedia.awardedArticles());
    set('lists_at', now().getTime());
  }

  // Eine Liste je Durchgang, das schont den Abfragedienst von Wikidata.
  async function updateNotable() {
    for (let index = 0; index < wikidata.notableCount; index++) {
      if (!isOlderThan(`notable_at_${index}`, LIST_MAX_AGE)) continue;
      // Schlägt die Abfrage fehl, ist sie erst morgen wieder dran und hält die anderen nicht auf.
      set(`notable_at_${index}`, now().getTime() - LIST_MAX_AGE + DAY_MS);
      saveArticles(await wikidata.notableArticles(index));
      set(`notable_at_${index}`, now().getTime());
      return;
    }
  }

  async function updateTeasers() {
    const today = now();
    const current = today.getFullYear() * 12 + today.getMonth();
    const load = async (index) =>
      saveArticles(await wikipedia.teasers(Math.floor(index / 12), (index % 12) + 1));

    if (isOlderThan('teasers_at', DAY_MS)) {
      // Am Monatsanfang noch einmal den Vormonat, damit keine letzten Tage fehlen.
      if (today.getDate() <= 2) await load(current - 1);
      await load(current);
      set('teasers_at', today.getTime());
    }
    const open = count("SELECT COUNT(*) AS count FROM candidates WHERE used = 0 AND topic IS NULL AND event_date IS NULL");
    const month = Number(get('teaser_month') ?? current - 1);
    if (open < TEASER_STOCK && month >= FIRST_TEASER_MONTH) {
      try {
        await load(month);
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      set('teaser_month', month - 1);
    }
  }

  async function updateDays() {
    for (const offset of [0, 1]) {
      const date = new Date(now().getTime() + offset * DAY_MS);
      const key = `day_${isoDay(date).slice(5)}`;
      if (get(key) === String(date.getFullYear())) continue;
      const events = await wikipedia.onThisDay(date.getMonth() + 1, date.getDate());
      transaction(() => {
        for (const event of events) {
          addCandidate.run(`tag:${event.date}:${event.title}`, event.title, 'gesch', event.teaser, event.date);
        }
      });
      set(key, date.getFullYear());
    }
  }

  async function updateFacts() {
    // Jede Tabelle einzeln: Eine langsame Abfrage darf die anderen nicht verhindern.
    let failure;
    for (const name of wikidata.factNames) {
      if (!isOlderThan(`facts_at_${name}`, LIST_MAX_AGE)) continue;
      try {
        const rows = await wikidata.facts(name);
        set('facts', JSON.stringify({ ...JSON.parse(get('facts') ?? '{}'), [name]: rows }));
        set(`facts_at_${name}`, now().getTime());
      } catch (error) {
        failure = error;
      }
    }
    if (failure) throw failure;
  }

  function makePuzzles() {
    const facts = JSON.parse(get('facts') ?? '{}');
    // Der Vorrat gilt je Rätselart, sonst verdrängt eine häufige Art die anderen.
    const stock = new Map(db.prepare(
      `SELECT ${PUZZLE_TYPE_SQL} AS type, COUNT(*) AS count FROM cards
       WHERE kind <> 'fact' AND seen_at IS NULL AND reported = 0 GROUP BY type`,
    ).all().map((row) => [row.type, row.count]));
    transaction(() => {
      for (const type of PUZZLE_TYPES) {
        for (let attempt = 0; attempt < 40; attempt++) {
          const puzzle = makePuzzle(type, facts, random);
          if (!puzzle) continue;
          const key = puzzleType(puzzle.sourceKey);
          if ((stock.get(key) ?? 0) >= PUZZLES_PER_TYPE) break;
          stock.set(key, (stock.get(key) ?? 0) + saveCard(puzzle));
        }
      }
    });
  }

  async function makeCards(candidates) {
    if (!candidates.length) return;
    const articles = await wikipedia.articles([...new Set(candidates.map(({ title }) => title))]);
    transaction(() => {
      for (const candidate of candidates) {
        markUsed.run(candidate.key);
        const article = articles.get(candidate.title);
        const topic = article && (candidate.topic ?? topicOfCategories(article.categories));
        if (!topic) continue;
        saveCard({
          ...article,
          sourceKey: candidate.event_date ? candidate.key : `dewiki:${article.pageId}`,
          topic,
          kind: 'fact',
          title: candidate.teaser ?? article.title,
          eventDate: candidate.event_date,
        });
      }
    });
  }

  const openCandidates = (where, ...values) =>
    db.prepare(`SELECT * FROM candidates WHERE used = 0 AND ${where} ORDER BY RANDOM() LIMIT ${BATCH_SIZE}`).all(...values);

  async function makeFactCards() {
    const today = now();
    const tomorrow = new Date(today.getTime() + DAY_MS);
    await makeCards(openCandidates('substr(event_date, 6) IN (?, ?)', isoDay(today).slice(5), isoDay(tomorrow).slice(5)));

    let batches = 0;
    const unseen = "FROM cards WHERE kind = 'fact' AND seen_at IS NULL AND reported = 0";
    // Erst je Thema eine Ladung, damit schon nach kurzer Zeit alles vertreten ist.
    for (let round = 0; batches < BATCHES_PER_RUN && round < BATCHES_PER_RUN; round++) {
      const before = batches;
      const teaserCards = count(`SELECT COUNT(*) AS count ${unseen} AND title LIKE '%.'`);
      if (teaserCards < TEASER_CARDS) {
        const teasers = openCandidates('topic IS NULL AND event_date IS NULL');
        if (teasers.length) {
          await makeCards(teasers);
          batches++;
        }
      }
      // Das knappste Thema zuerst, falls die Quelle mittendrin drosselt.
      const topics = enabledTopics(db);
      const stock = topics.map((topic) => [topic, count(`SELECT COUNT(*) AS count ${unseen} AND topic = ?`, topic)]);
      for (const [topic, cards] of stock.sort((a, b) => a[1] - b[1])) {
        if (cards >= FACT_STOCK / topics.length) continue;
        const articles = openCandidates('topic = ? AND event_date IS NULL', topic);
        if (!articles.length) continue;
        await makeCards(articles);
        batches++;
      }
      if (batches === before) break;
    }
  }

  let running = null;

  async function runOnce() {
    const steps = {
      'erste Rätsel': makePuzzles,
      Rätseldaten: updateFacts,
      Rätsel: makePuzzles,
      Jahrestage: updateDays,
      'Schon gewusst?': updateTeasers,
      Karten: makeFactCards,
      Artikellisten: updateLists,
      'Themen aus Wikidata': updateNotable,
      'weitere Karten': makeFactCards,
      Bilder: afterRun ?? (() => {}),
    };
    for (const [name, step] of Object.entries(steps)) {
      try {
        await step();
      } catch (error) {
        // Fällt eine Quelle aus, liefern die anderen weiter.
        console.error(`Nachschub „${name}“ fehlgeschlagen: ${error.message}`);
      }
    }
    const unseen = count('SELECT COUNT(*) AS count FROM cards WHERE seen_at IS NULL AND reported = 0');
    console.log(`Nachschub fertig: ${unseen} ungesehene Karten auf Vorrat`);
  }

  const run = () => {
    running ??= runOnce().finally(() => {
      running = null;
    });
    return running;
  };

  return {
    run,
    /** Läuft dauerhaft, bei knappem Vorrat in kürzeren Abständen. */
    start() {
      let timer;
      let stopped = false;
      const loop = async () => {
        await run();
        if (stopped) return;
        const isLow = enabledTopics(db).some((topic) => count(
          "SELECT COUNT(*) AS count FROM cards WHERE kind = 'fact' AND seen_at IS NULL AND reported = 0 AND topic = ?", topic,
        ) < LOW_STOCK);
        timer = setTimeout(loop, isLow ? RUN_SOON_MS : RUN_EVERY_MS);
      };
      loop();
      return () => {
        stopped = true;
        clearTimeout(timer);
      };
    },
  };
}
