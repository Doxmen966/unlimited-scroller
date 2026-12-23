import { PUZZLE_TYPE_SQL, puzzleType } from './feed.js';
import { TOPICS, disabledSources, enabledTopics, listProfiles } from './profiles.js';
import { shorten } from './sources/text.js';
import { FILTERED_TOPICS, isUnwanted, topicOfCategories } from './sources/topics.js';
import { PUZZLE_TYPES, makePuzzle } from './sources/wikidata.js';
import { BATCH_SIZE, articleTitle, articleUrl } from './sources/wikipedia.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const LIST_MAX_AGE = 30 * DAY_MS;
const RUN_EVERY_MS = 15 * 60 * 1000;
const RUN_SOON_MS = 2 * 60 * 1000;
const LOW_STOCK = 8; // je Kategorie

const PUZZLES_PER_TYPE = 6;
const FACT_STOCK = 200; // verteilt auf die eingeschalteten Kategorien,
const MIN_FACT_STOCK = 15; // aber mindestens so viele je Kategorie
const NEWS_MAX_AGE = 30 * DAY_MS;
const SOURCE_MAX_AGE = 12 * 60 * 60 * 1000;
const SOURCE_RETRY_MS = 60 * 60 * 1000;
const LISTS_PER_RUN = 5;
const TEASER_STOCK = 200; // noch ungeprüfte „Schon gewusst?“-Beiträge
const TEASER_CARDS = 150;
const BATCHES_PER_RUN = 12;
const REPAIR_BATCHES = 5;
const EXPLANATION_LIMIT = 220; // je Artikel, wenn es mehrere sind
const FIRST_TEASER_MONTH = 2008 * 12;

const isoDay = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Hält den Vorrat an ungesehenen Karten aus festen Quellen aufgefüllt. */
export function createRefill({ db, wikipedia, wikidata, sources = [], afterRun, now = () => new Date(), random = Math.random }) {
  const topicLists = [...wikidata.lists, ...wikipedia.lists];
  const readMeta = db.prepare('SELECT value FROM meta WHERE key = ?');
  const writeMeta = db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  );
  const addCandidate = db.prepare(
    `INSERT INTO candidates (key, title, topic, teaser, event_date) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET teaser = COALESCE(teaser, excluded.teaser), topic = COALESCE(excluded.topic, topic)`,
  );
  const addCard = db.prepare(
    `INSERT INTO cards (source_key, topic, kind, title, text, puzzle, image_url, credit, license_url, event_date, source_name, source_url, image_checked, source, video, published)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (source_key) DO NOTHING`,
  );
  const moveCard = db.prepare(
    "UPDATE cards SET topic = ? WHERE source_url = ? AND kind = 'fact' AND event_date IS NULL",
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
    card.sourceName ?? null, card.sourceUrl ?? null, Number(card.imageChecked ?? false),
    card.source ?? null, card.video ? JSON.stringify(card.video) : null, card.published ?? null,
  ).changes;

  const saveArticles = (articles) => transaction(() => {
    const known = new Set(db.prepare("SELECT source_url AS url FROM cards WHERE kind = 'fact'").all().map(({ url }) => url));
    for (const { title, topic = null, teaser = null } of articles) {
      addCandidate.run(`artikel:${title}`, title, topic, teaser, null);
      // Karten aus früheren Versionen wandern mit, wenn ihr Thema inzwischen genauer ist.
      if (topic && known.has(articleUrl(title))) moveCard.run(topic, articleUrl(title));
    }
  });

  async function updateLists() {
    if (!isOlderThan('lists_at', LIST_MAX_AGE)) return;
    saveArticles(await wikipedia.awardedArticles());
    set('lists_at', now().getTime());
  }

  /** Kategorien, die mindestens ein Profil sehen will. */
  const wantedTopics = () => {
    const wanted = new Set(listProfiles(db).flatMap(({ id }) => enabledTopics(db, id)));
    return TOPICS.filter((topic) => wanted.has(topic));
  };

  const UNSEEN = `FROM cards LEFT JOIN card_states ON card_id = id AND profile_id = ?
    WHERE seen_at IS NULL AND COALESCE(reported, 0) = 0`;

  /** Ungesehene Faktenkarten einer Kategorie. Es zählt das Profil, dem am wenigsten bleibt. */
  const factStock = (topic) => Math.min(...listProfiles(db)
    .filter(({ id }) => enabledTopics(db, id).includes(topic))
    .map(({ id }) => count(`SELECT COUNT(*) AS count ${UNSEEN} AND kind = 'fact' AND source IS NULL AND topic = ?`, id, topic)));

  const isPending = ({ id, topic }) => wantedTopics().includes(topic) && isOlderThan(`list_at_${id}`, LIST_MAX_AGE);

  // Nur wenige Listen je Durchgang, das schont die Dienste. Zuerst, wo am wenigsten vorgemerkt ist.
  async function updateTopicLists() {
    const open = new Map(db.prepare(
      'SELECT topic, COUNT(*) AS count FROM candidates WHERE used = 0 AND topic IS NOT NULL GROUP BY topic',
    ).all().map(({ topic, count: size }) => [topic, size]));
    const pending = topicLists.filter(isPending).sort((a, b) => (open.get(a.topic) ?? 0) - (open.get(b.topic) ?? 0));
    let failure;
    for (const { id, topic, load } of pending.slice(0, LISTS_PER_RUN)) {
      try {
        const titles = await load();
        saveArticles(titles.map((title) => ({ title, topic })));
        set(`list_at_${id}`, now().getTime());
      } catch (error) {
        // Erst morgen wieder, damit eine kaputte Liste die anderen nicht aufhält.
        set(`list_at_${id}`, now().getTime() - LIST_MAX_AGE + DAY_MS);
        failure = error;
      }
    }
    if (failure) throw failure;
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
    // Bei mehreren Profilen zählt das mit den wenigsten ungesehenen.
    const perProfile = listProfiles(db).map(({ id }) => new Map(db.prepare(
      `SELECT ${PUZZLE_TYPE_SQL} AS type, COUNT(*) AS count ${UNSEEN} AND kind <> 'fact' GROUP BY type`,
    ).all(id).map((row) => [row.type, row.count])));
    const stock = new Map();
    transaction(() => {
      for (const type of PUZZLE_TYPES) {
        for (let attempt = 0; attempt < 40; attempt++) {
          const puzzle = makePuzzle(type, facts, random);
          if (!puzzle) continue;
          const key = puzzleType(puzzle.sourceKey);
          if (!stock.has(key)) stock.set(key, Math.min(...perProfile.map((counts) => counts.get(key) ?? 0)));
          if (stock.get(key) >= PUZZLES_PER_TYPE) break;
          stock.set(key, stock.get(key) + saveCard(puzzle));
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
        if (!article || (FILTERED_TOPICS.includes(candidate.topic) && isUnwanted(article.categories))) continue;
        const topic = candidate.topic ?? topicOfCategories(article.categories);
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
    // Erst je Thema eine Ladung, damit schon nach kurzer Zeit alles vertreten ist.
    for (let round = 0; batches < BATCHES_PER_RUN && round < BATCHES_PER_RUN; round++) {
      const before = batches;
      const teaserCards = Math.min(...listProfiles(db).map(({ id }) =>
        count(`SELECT COUNT(*) AS count ${UNSEEN} AND kind = 'fact' AND source IS NULL AND title LIKE '%.'`, id)));
      if (teaserCards < TEASER_CARDS) {
        const teasers = openCandidates('topic IS NULL AND event_date IS NULL');
        if (teasers.length) {
          await makeCards(teasers);
          batches++;
        }
      }
      // Das knappste Thema zuerst, falls die Quelle mittendrin drosselt.
      const topics = wantedTopics();
      const stock = topics.map((topic) => [topic, factStock(topic)]);
      for (const [topic, cards] of stock.sort((a, b) => a[1] - b[1])) {
        if (batches >= BATCHES_PER_RUN || cards >= Math.max(MIN_FACT_STOCK, FACT_STOCK / topics.length)) continue;
        const articles = openCandidates('topic = ? AND event_date IS NULL', topic);
        if (!articles.length) continue;
        await makeCards(articles);
        batches++;
      }
      if (batches === before) break;
    }
  }

  /** Neue Videos und Meldungen aus allen Quellen, die mindestens ein Profil sehen will. */
  async function updateSources() {
    // Alte Meldungen sind überholt. Was jemand gesehen, bewertet oder gemerkt hat, bleibt.
    db.prepare(
      `DELETE FROM cards WHERE source = 'heise' AND published < ? AND id NOT IN (SELECT card_id FROM card_states)`,
    ).run(isoDay(new Date(now().getTime() - NEWS_MAX_AGE)));
    const wanted = ({ id }) => listProfiles(db).some((profile) => !disabledSources(db, profile.id).includes(id));
    const isKnown = (key) => count('SELECT COUNT(*) AS count FROM cards WHERE source_key = ?', key) > 0;
    let failure;
    for (const { id, load } of sources.filter(wanted)) {
      if (!isOlderThan(`source_at_${id}`, SOURCE_MAX_AGE)) continue;
      try {
        const cards = await load(isKnown);
        transaction(() => cards.forEach((card) => saveCard({ ...card, source: id, kind: 'fact', imageChecked: true })));
        set(`source_at_${id}`, now().getTime());
      } catch (error) {
        set(`source_at_${id}`, now().getTime() - SOURCE_MAX_AGE + SOURCE_RETRY_MS);
        failure = error;
      }
    }
    if (failure) throw failure;
  }

  /** Sucht Bilder zu Karten, die noch keins haben. Ungesehene zuerst. */
  async function addMissingImages() {
    const next = db.prepare(
      `SELECT id, source_url AS url FROM cards WHERE kind = 'fact' AND image_url IS NULL AND image_checked = 0
       ORDER BY id IN (SELECT card_id FROM card_states WHERE seen_at IS NOT NULL), id DESC LIMIT ${BATCH_SIZE}`,
    );
    const save = db.prepare('UPDATE cards SET image_url = ?, credit = ?, license_url = ?, image_checked = 1 WHERE id = ?');
    for (let batch = 0; batch < REPAIR_BATCHES; batch++) {
      const cards = next.all().map(({ id, url }) => ({ id, title: articleTitle(url) }));
      if (!cards.length) return;
      const articles = await wikipedia.articles([...new Set(cards.map(({ title }) => title).filter(Boolean))]);
      // Fällt Wikidata aus, beim nächsten Durchgang weitermachen statt dieselben Karten endlos zu prüfen.
      if ([...articles.values()].some((article) => article?.imageChecked === false)) return;
      transaction(() => {
        for (const { id, title } of cards) {
          const { imageUrl = null, credit = null, licenseUrl = null } = articles.get(title) ?? {};
          save.run(imageUrl, credit, licenseUrl, id);
        }
      });
    }
  }

  /** Legt zu ungelösten Rätseln Artikelanfänge ab, damit die Auflösung sofort mehr erzählt. */
  async function explainPuzzles() {
    const open = db.prepare(
      `SELECT id, puzzle FROM cards WHERE kind <> 'fact' AND explanation IS NULL
       ORDER BY id IN (SELECT card_id FROM card_states WHERE seen_at IS NOT NULL), id DESC`,
    ).all().map(({ id, puzzle }) => {
      const { topics, about } = JSON.parse(puzzle);
      return { id, titles: topics ?? (about ? [about] : []) };
    });
    const save = db.prepare('UPDATE cards SET explanation = ? WHERE id = ?');
    for (let batch = 0; batch < REPAIR_BATCHES && open.length; batch++) {
      const titles = new Set();
      const cards = [];
      while (open.length && titles.size + open[0].titles.length <= BATCH_SIZE) {
        cards.push(open.shift());
        for (const title of cards.at(-1).titles) titles.add(title);
      }
      const articles = titles.size ? await wikipedia.articles([...titles], { withImages: false }) : new Map();
      transaction(() => {
        for (const { id, titles: wanted } of cards) {
          const explanation = wanted.map((title) => articles.get(title)).filter(Boolean).map(({ title, text, sourceUrl }) => ({
            title, url: sourceUrl, text: (wanted.length > 1 && shorten(text, EXPLANATION_LIMIT)) || text,
          }));
          save.run(JSON.stringify(explanation), id);
        }
      });
    }
  }

  let running = null;
  let repeat = false;

  async function runOnce() {
    const steps = {
      'erste Rätsel': makePuzzles,
      Rätseldaten: updateFacts,
      Rätsel: makePuzzles,
      Jahrestage: updateDays,
      'Schon gewusst?': updateTeasers,
      Karten: makeFactCards,
      'Videos und Meldungen': updateSources,
      Artikellisten: updateLists,
      Themenlisten: updateTopicLists,
      'weitere Karten': makeFactCards,
      Auflösungen: explainPuzzles,
      'fehlende Bilder': addMissingImages,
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
    console.log(`Nachschub fertig: ${count('SELECT COUNT(*) AS count FROM cards')} Karten insgesamt`);
  }

  const run = () => {
    // Ändert sich die Auswahl mittendrin, folgt gleich noch ein Durchgang.
    repeat = running !== null;
    running ??= (async () => {
      do {
        repeat = false;
        await runOnce();
      } while (repeat);
    })().finally(() => {
      running = null;
    });
    return running;
  };

  // Knapp ist eine Kategorie nur, solange ihre Quellen noch etwas hergeben.
  const isLow = (topic) => factStock(topic) < LOW_STOCK && (topicLists.some((list) => list.topic === topic && isPending(list))
    || count('SELECT COUNT(*) AS count FROM candidates WHERE used = 0 AND topic = ?', topic) > 0);

  return {
    run,
    /** Läuft dauerhaft, bei knappem Vorrat in kürzeren Abständen. */
    start() {
      let timer;
      let stopped = false;
      const loop = async () => {
        await run();
        if (stopped) return;
        timer = setTimeout(loop, wantedTopics().some(isLow) ? RUN_SOON_MS : RUN_EVERY_MS);
      };
      loop();
      return () => {
        stopped = true;
        clearTimeout(timer);
      };
    },
  };
}
