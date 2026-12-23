import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PUZZLE_KINDS, TOPICS, SOURCES } from '../public/topics.js';
import { puzzleType } from '../src/feed.js';
import { createHttp } from '../src/http.js';
import { createImages } from '../src/images.js';
import { createRefill } from '../src/refill.js';
import { htmlToText, sentences, shorten } from '../src/sources/text.js';
import { CATEGORIES, topicOfCategories } from '../src/sources/topics.js';
import { createNews, headlineTopic, parseHeise } from '../src/sources/news.js';
import { createVideos, parseChannel, parseClip, parsePlanetClip, parsePlanetList } from '../src/sources/videos.js';
import { PUZZLE_TYPES, createWikidata, earliestYear, makePuzzle, unambiguous } from '../src/sources/wikidata.js';
import { articleTitle, articleUrl, createWikipedia, parseAwardList, parseTeasers, pickContext, withoutPhonetics } from '../src/sources/wikipedia.js';
import { addCard, seededRandom, tempDatabase, tempDir } from './helpers.js';

test('Hochgestellte Zahlen bleiben erhalten, Unübersetzbares wird verworfen', () => {
  assert.equal(htmlToText('<p>Etwa 10<sup>6</sup> Kerne <sup>235</sup>U und CO<sub>2</sub></p>'), 'Etwa 10⁶ Kerne ²³⁵U und CO₂');
  assert.equal(htmlToText('Proxima ,Nächste‘ , ein Stern .'), 'Proxima ,Nächste‘, ein Stern.');
  assert.equal(htmlToText('<p>x<sup>abc</sup></p>'), null);
  assert.equal(htmlToText('<p><span class="mwe-math-element">E=mc2</span></p>'), null);
  assert.equal(htmlToText('Flug&shy;zeug &amp; mehr<sup class="reference">[1]</sup>'), 'Flugzeug & mehr');
});

test('Gekürzt wird nur am Satzende', () => {
  const text = 'Die Schlacht (490 v. Chr.) war am 12. September. Sie dauerte z. B. Stunden. Ein dritter Satz.';
  assert.deepEqual(sentences(text), [
    'Die Schlacht (490 v. Chr.) war am 12. September.', 'Sie dauerte z. B. Stunden.', 'Ein dritter Satz.',
  ]);
  assert.equal(shorten(text, 80), 'Die Schlacht (490 v. Chr.) war am 12. September. Sie dauerte z. B. Stunden.');
  assert.equal(shorten(text, 20), null);
});

const link = (title) => `<a rel="mw:WikiLink" href="https://de.wikipedia.org/wiki/X" title="${title}">${title}</a>`;

test('Aus den Listen ausgezeichneter Artikel bekommt jeder ein Thema, Unbekanntes fällt weg', () => {
  const html = `<h3>Geographie</h3><p><b>Gewässer:</b> ${link('Elbe')} <b>${link('Almsee')}</b></p>
    <h3>Sport</h3><p><b>Fußball:</b> ${link('Abseits')} <b>Cricket-Nationalmannschaften:</b> ${link('Cricket')}</p>
    <h3>Technik</h3><p><b>Kraftfahrzeuge:</b> ${link('VW Käfer')} <b>Raumfahrt:</b> ${link('Apollo 11')}</p>`;
  assert.deepEqual(parseAwardList(html), [
    { title: 'Elbe', topic: 'geo' }, { title: 'Almsee', topic: 'geo' }, { title: 'Abseits', topic: 'sport' },
    { title: 'VW Käfer', topic: 'auto' }, { title: 'Apollo 11', topic: 'weltraum' },
  ]);
});

test('„Schon gewusst?“ liefert nur Sätze mit eindeutigem Artikel', () => {
  const box = (text) => `<span style="font-weight:bold;">1. Mai 2012</span><br/><p>${text}</p></div>`;
  const html = box(`Der ${link('Sverdrup-Kanal')} ist meist vereist.`) + box(`${link('A')} und ${link('B')} sind zwei.`);
  assert.deepEqual(parseTeasers(html), [{ title: 'Sverdrup-Kanal', teaser: 'Der Sverdrup-Kanal ist meist vereist.' }]);
});

test('Lautschrift fällt weg, andere Klammern bleiben', () => {
  assert.equal(withoutPhonetics('Paris (deutsch: [paˈʁiːs]) ist (seit 987) Hauptstadt.'), 'Paris ist (seit 987) Hauptstadt.');
  assert.equal(withoutPhonetics('Rio ([ˈʁi.u d(ʒi)], „Fluss“) liegt am Meer.'), 'Rio („Fluss“) liegt am Meer.');
});

test('Hintergrund bringt Neues, bei Ereignissen zuerst das passende Datum', () => {
  const html = `<p>Er war Politiker. Er wurde 1921 geboren und lebte lange in Paris, der Hauptstadt.</p><h2>Leben</h2>
    <p>Seine Laufbahn begann er in der Normandie, wo er mehrere Ämter innehatte.</p>
    <p>Am 24. Dezember 1976 wurde er in Paris erschossen, als er eine Wohnung verließ.</p>`;
  const plain = pickContext(html, { shown: 'Er war Politiker.' });
  assert.equal(plain[0], 'Er wurde 1921 geboren und lebte lange in Paris, der Hauptstadt.');
  assert.match(pickContext(html, { eventDate: '1976-12-24' })[0], /^Am 24\. Dezember 1976/);
});

test('Kategorien ergeben ein Thema oder nichts', () => {
  assert.equal(topicOfCategories(['Kratersee', 'See in Mexiko', 'Geographie (Michoacán)']), 'geo');
  assert.equal(topicOfCategories(['Mann', 'Geboren 1901', 'Fußballspieler (Norwegen)']), 'sport');
  assert.equal(topicOfCategories(['Mann', 'Geboren 1901']), 'personen');
  assert.equal(topicOfCategories(['Literatur (20. Jahrhundert)', 'Literatur (Italienisch)']), 'lit');
  assert.equal(topicOfCategories(['Album 1999', 'Mordopfer']), null);
  assert.equal(topicOfCategories(['Ungeklärter Kriminalfall', 'Serienmörder (Vereinigtes Königreich)']), null);
  assert.equal(topicOfCategories(['Gegründet 1956']), null);
  // Wortteile dürfen nicht täuschen: Mitglied ist kein Lied, Transport kein Sport.
  assert.equal(topicOfCategories(['Mitglied der Akademie', 'Person (Hamburg )', 'Transport', 'Verband', 'Geologe']), 'natur');
  assert.equal(topicOfCategories(['Staat in Afrika', 'Verwaltungseinheit als Namensgeber für einen Asteroiden']), 'geo');
  assert.equal(topicOfCategories(['Arzneistoff', 'Psychotroper Wirkstoff']), 'medizin');
});

test('Jede Kategorie hat Farbe und Quelle, jede Rätselart gehört zu einer Gruppe', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const lists = [...createWikidata({}, {}).lists.map(({ topic }) => topic), ...CATEGORIES.map(([topic]) => topic)];
  for (const topic of Object.keys(TOPICS)) {
    assert.match(css, new RegExp(`^\\.${topic} \\{ --card: #\\w+; --ink: #\\w+; \\}$`, 'm'));
    assert.ok(lists.includes(topic), topic);
  }
  assert.ok(lists.every((topic) => topic in TOPICS));
  const ids = createWikidata({}, {}).lists.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  const random = seededRandom(3);
  const made = new Set(PUZZLE_TYPES.flatMap((type) =>
    Array.from({ length: 40 }, () => makePuzzle(type, facts, random)).filter(Boolean).map(({ sourceKey }) => puzzleType(sourceKey))));
  assert.deepEqual([...made].sort(), Object.values(PUZZLE_KINDS).flatMap(({ types }) => types).sort());
});

test('Logikrätsel haben genau die eine angegebene Lösung', () => {
  const random = seededRandom(5);
  for (let i = 0; i < 60; i++) {
    const { title, puzzle } = makePuzzle('order', {}, random);
    const older = [...title.matchAll(/(\w+) ist (älter|jünger) als (\w+)\./g)]
      .map(([, a, word, b]) => (word === 'älter' ? [a, b] : [b, a]));
    const names = [...new Set(older.flat())];
    const rank = (name) => older.some(([, b]) => b === name) ? 1 + rank(older.find(([, b]) => b === name)[0]) : 0;
    assert.deepEqual(names.map(rank).sort(), [0, 1, 2, 3, 4]);
    const place = { 'am ältesten': 0, 'am zweitältesten': 1, 'genau in der Mitte': 2, 'am jüngsten': 4 }[title.match(/Wer ist (.+)\?$/)[1]];
    assert.equal(rank(puzzle.options[puzzle.answer]), place, title);
  }
});

const facts = {
  states: Array.from({ length: 12 }, (_, i) => ({
    id: `Q${i + 1000}`, title: `Land${'abcdefghijkl'[i]}`, capital: `Stadt ${i}`, population: 1e6 * 2 ** i, area: 2000 * 2 ** i,
  })),
  mountains: [{ id: 'Q1', title: 'Berg (Alpen)', height: 3000.4 }],
  elements: Array.from({ length: 8 }, (_, i) => ({ id: `Q${i}`, title: `Element ${i}`, symbol: `E${i}`, number: i + 1 })),
  launches: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `Sonde ${i}`, year: 1960 + 6 * i })),
  events: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `Ereignis ${i} (${1000 + 90 * i})`, year: 1000 + 90 * i })),
  software: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `System ${i}`, year: 1960 + 6 * i })),
  films: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `Film ${i}`, year: 1960 + 6 * i })),
  games: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `Spiel ${i}`, year: 1960 + 6 * i })),
  flags: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `Staat ${i}`, imageUrl: 'https://example.org/f.png', credit: 'gemeinfrei' })),
  paintings: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `Bild ${i}`, who: `Malerin ${i % 5}`, imageUrl: 'https://example.org/b.jpg' })),
  books: Array.from({ length: 9 }, (_, i) => ({ id: `Q${i}`, title: `Buch ${i}`, who: `Autorin ${i % 5}` })),
};

test('Rätsel haben genau eine richtige und auswählbare Lösung', () => {
  const random = seededRandom(7);
  for (const type of PUZZLE_TYPES) {
    const puzzles = Array.from({ length: 30 }, () => makePuzzle(type, facts, random)).filter(Boolean);
    assert.ok(puzzles.length > 0, type);
    for (const { kind, title, puzzle } of puzzles) {
      if (kind === 'quiz') {
        assert.equal(new Set(puzzle.options).size, type === 'compare' ? 2 : 4, title);
        assert.ok(puzzle.answer >= 0 && puzzle.answer < puzzle.options.length);
        assert.ok(puzzle.about);
        assert.doesNotMatch(puzzle.options.join(), /\(\d+\)/);
      } else if (kind === 'guess') {
        assert.ok(puzzle.answer >= puzzle.min && puzzle.answer <= puzzle.max, title);
      } else {
        assert.ok(puzzle.answer > 0 && puzzle.answer < 256);
      }
    }
  }
  const largest = makePuzzle('population', facts, random);
  const values = largest.puzzle.options.map((name) => name.charCodeAt(4));
  assert.equal(values[largest.puzzle.answer], Math.max(...values));
  const earliest = makePuzzle('launchOrder', facts, random);
  const order = earliest.puzzle.options.map((name) => Number(name.split(' ')[1]));
  assert.equal(order[earliest.puzzle.answer], Math.min(...order));
  for (let i = 0; i < 50; i++) {
    const { title, puzzle } = makePuzzle('compare', facts, random);
    const [, second, first] = title.match(/als (\w+): (\w+)$/);
    assert.equal(puzzle.answer, first > second ? 0 : 1, title);
    const hex = makePuzzle('hex', {}, random);
    assert.equal(Number(hex.puzzle.options[hex.puzzle.answer]), parseInt(hex.title.match(/(\w+)\?/)[1], 16));
  }
});

test('Widersprüchliche Angaben aus Wikidata werden nicht verwendet', () => {
  const rows = [{ id: 'Q1', year: 1950 }, { id: 'Q1', year: 1951 }, { id: 'Q2', year: 1960 }, { id: 'Q2', year: 1960 }];
  assert.deepEqual(unambiguous(rows).map(({ id }) => id), ['Q2']);
  assert.deepEqual(earliestYear(rows).map(({ year }) => year), [1950, 1960]);
});

const article = (title, categories) => [title, {
  pageId: title.length, title, text: `${title} ist ein Artikel.`, categories,
  sourceName: 'Wikipedia', sourceUrl: 'https://de.wikipedia.org/',
}];

test('Nachschub füllt den Vorrat ohne Doppelte, auch wenn eine Quelle ausfällt', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  const db = tempDatabase(t);
  const refill = createRefill({
    db,
    random: seededRandom(),
    now: () => new Date(2026, 11, 23, 12),
    wikipedia: {
      awardedArticles: async () => { throw new Error('nicht erreichbar'); },
      teasers: async (year, month) => (year === 2026 && month === 12
        ? [{ title: 'Kratersee', teaser: 'Der Kratersee ist alt.' }, { title: 'Popstar', teaser: 'Singt.' }] : []),
      onThisDay: async (month, day) => [{ date: `1947-${month}-${day}`, teaser: 'Etwas geschieht.', title: 'Transistor' }],
      lists: [{ id: 'kaputt', topic: 'musik', load: async () => { throw new Error('Liste fehlt'); } }],
      articles: async () => new Map([
        article('Kratersee', ['See in Mexiko']), article('Popstar', ['Gegründet 1999']), article('Transistor', ['Halbleiter']),
      ]),
    },
    wikidata: {
      factNames: ['launches', ...Object.keys(facts).filter((name) => name !== 'launches')],
      facts: async (name) => {
        if (name === 'launches') throw new Error('zu langsam');
        return facts[name];
      },
      lists: [{ id: 'gut', topic: 'geo', load: async () => ['Kratersee'] }],
    },
    sources: [
      { id: 'planet', load: async () => { throw new Error('Video fehlt'); } },
      { id: 'terrax', load: async () => [{
        sourceKey: 'commons:X', topic: 'geo', title: 'Clip', text: 'Text', sourceName: 'Q', sourceUrl: 'https://example.org/', video: { seconds: 5 },
      }] },
    ],
  });
  await refill.run();
  const cards = db.prepare("SELECT * FROM cards WHERE kind = 'fact' AND video IS NULL ORDER BY topic, event_date").all();
  assert.deepEqual(cards.map(({ title, topic, event_date: date }) => [title, topic, date]), [
    ['Der Kratersee ist alt.', 'geo', null],
    ['Etwas geschieht.', 'gesch', '1947-12-23'],
    ['Etwas geschieht.', 'gesch', '1947-12-24'],
  ]);
  const messages = errors.mock.calls.map((call) => call.arguments[0]).join();
  assert.match(messages, /Rätseldaten.*zu langsam/);
  assert.match(messages, /Artikellisten.*nicht erreichbar/);
  assert.match(messages, /Themenlisten.*Liste fehlt/);
  assert.match(messages, /Videos und Meldungen.*Video fehlt/);
  assert.equal(db.prepare('SELECT video FROM cards WHERE source = ?').get('terrax').video, '{"seconds":5}');
  const puzzleTypes = new Set(db.prepare("SELECT source_key AS key FROM cards WHERE kind <> 'fact'").all().map(({ key }) => puzzleType(key)));
  assert.ok(puzzleTypes.size >= 10, [...puzzleTypes].join());
  assert.ok(!puzzleTypes.has('launch'));
  await refill.run();
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM cards WHERE kind = 'fact'").get().count, 4);
});

test('Kleine Fotos zählen, fehlende kommen aus Wikidata', async (t) => {
  t.mock.method(console, 'error', () => {});
  const page = (title, item, pageimage) => ({
    pageid: title.length, title, pageimage, pageprops: { wikibase_item: item },
    extract: `<p>${title} ist eine Person, über die hier genug Text für eine Karte steht, wirklich genug Text.</p>`,
  });
  const info = (width) => [{
    width, mime: 'image/jpeg', thumburl: `https://example.org/${width}.jpg`,
    extmetadata: { LicenseShortName: { value: 'CC0' } },
  }];
  let online = true;
  const { articles } = createWikipedia({
    json: async (url) => {
      const { searchParams: query, hostname } = new URL(url);
      if (hostname === 'query.wikidata.org') {
        if (!online) throw new Error('aus');
        assert.match(query.get('query'), /wd:Q2 wd:Q3/);
        const file = (id, name) => ({ item: { value: `http://x/${id}` }, file: { value: `http://x/${name}` } });
        return { results: { bindings: [file('Q2', 'Foto%20B.jpg'), file('Q2', 'Logo.svg')] } };
      }
      if (query.get('prop') === 'imageinfo') {
        const widths = { 'Datei:A.jpg': 431, 'Datei:Winzig.jpg': 120, 'Datei:Foto B.jpg': 900 };
        return { query: { pages: query.get('titles').split('|').map((title) => ({ title, imageinfo: info(widths[title]) })) } };
      }
      return { query: { pages: [page('A', 'Q1', 'A.jpg'), page('BB', 'Q2', 'Winzig.jpg'), page('CCC', 'Q3')] } };
    },
  });
  const urls = async () => [...(await articles(['A', 'BB', 'CCC'])).values()].map(({ imageUrl, imageChecked }) => [imageUrl, imageChecked]);
  assert.deepEqual(await urls(), [['https://example.org/431.jpg', true], ['https://example.org/900.jpg', true], [undefined, true]]);
  online = false;
  assert.deepEqual((await urls())[1], [undefined, false]);
  assert.equal(articleTitle(articleUrl('Wer? Ich (Film)')), 'Wer? Ich (Film)');
  assert.equal(articleTitle('https://www.wikidata.org/wiki/Q1'), null);
});

test('Vorhandene Karten bekommen Bilder, Rätsel eine Erklärung', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  const db = tempDatabase(t);
  const [card, quiz, old] = [addCard(db), addCard(db, { kind: 'quiz' }), addCard(db, { kind: 'quiz' })];
  db.prepare('UPDATE cards SET source_url = ? WHERE id = ?').run(articleUrl('Betty White'), card);
  db.prepare('UPDATE cards SET puzzle = ? WHERE id = ?').run('{"answer":0,"topics":["Chile","Fehlt","Peru"]}', quiz);
  db.prepare('UPDATE cards SET puzzle = ? WHERE id = ?').run('{"answer":0,"about":"Chile"}', old);
  const asked = [];
  const fail = async () => { throw new Error('aus'); };
  const refill = createRefill({
    db,
    wikipedia: {
      lists: [], awardedArticles: fail, teasers: fail, onThisDay: fail,
      articles: async (titles, options) => {
        asked.push(...titles);
        return new Map(titles.map((title) => [title, title === 'Fehlt' ? null : {
          title, text: `${title} ist lang. X${'x'.repeat(230)}.`, sourceUrl: articleUrl(title),
          ...(options?.withImages !== false && { imageUrl: 'https://example.org/b.jpg', credit: 'Foto', imageChecked: true }),
        }]));
      },
    },
    wikidata: { factNames: [], lists: [] },
  });
  await refill.run();
  const get = (id) => db.prepare('SELECT * FROM cards WHERE id = ?').get(id);
  assert.deepEqual([get(card).image_url, get(card).credit], ['https://example.org/b.jpg', 'Foto']);
  assert.deepEqual(JSON.parse(get(quiz).explanation).map(({ title, text }) => [title, text]),
    [['Chile', 'Chile ist lang.'], ['Peru', 'Peru ist lang.']]);
  assert.match(JSON.parse(get(old).explanation)[0].text, /x\.$/);
  asked.length = 0;
  await refill.run();
  assert.ok(!asked.includes('Betty White') && !asked.includes('Fehlt'), 'nichts wird doppelt abgefragt');
});

test('Nach „zu viele Anfragen“ wird gewartet und wiederholt', async () => {
  let calls = 0;
  const http = createHttp({
    userAgent: 'test/1', pauseMs: 0, backoffMs: 1,
    fetch: async (_, { headers }) => {
      assert.equal(headers['User-Agent'], 'test/1');
      return ++calls === 1 ? new Response('', { status: 429 }) : Response.json({ ok: true });
    },
  });
  const alive = setInterval(() => {}, 100);
  try {
    assert.deepEqual(await http.json('https://example.org/'), { ok: true });
  } finally {
    clearInterval(alive);
  }
  assert.equal(calls, 2);
});

test('Bilder werden einmal geladen und danach aus dem Speicher geliefert', async (t) => {
  t.mock.method(console, 'error', () => {});
  const db = tempDatabase(t);
  const good = addCard(db, { image: 'https://example.org/gut.jpg' });
  const bad = addCard(db, { image: 'https://example.org/seite.html' });
  let calls = 0;
  const { getImage, maintain } = createImages({
    db, dataDir: tempDir(t), pauseMs: 0,
    fetchBytes: async (url) => {
      calls++;
      return url.endsWith('.jpg') ? Buffer.from([0xff, 0xd8, 0xff]) : Buffer.from('<html>');
    },
  });
  const [first, second] = await Promise.all([getImage(good), getImage(good)]);
  assert.equal(first.type, 'image/jpeg');
  assert.deepEqual(second.bytes, first.bytes);
  await getImage(good);
  assert.equal(calls, 1);
  assert.equal(await getImage(bad), null);
  assert.equal(await getImage(9999), null);

  db.exec(`INSERT INTO card_states (profile_id, card_id, seen_at) SELECT 1, id, '2020-01-01T00:00:00Z' FROM cards`);
  await maintain();
  await getImage(good);
  assert.equal(calls, 3, 'altes Bild wurde gelöscht und bei Bedarf neu geladen');
});

const clip = (title, { license = 'CC BY 4.0', categories = '', seconds = 91.6, usage = ['Terra X (Reihe)', 'Bahamas', 'Blue_Hole_(Geologie)'] } = {}) => ({
  title: `File:${title}.webm`,
  globalusage: usage.map((name) => ({ title: name })),
  videoinfo: [{
    duration: seconds,
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:X',
    thumburl: 'https://thumb.wikimedia.org/x.jpg?utm=1',
    derivatives: ['240p.vp9.webm', '480p.vp9.webm', '360p.mpeg4.mov'].map((key) => ({
      transcodekey: key, type: 'video/x', src: `https://upload.wikimedia.org/${key}`,
    })),
    extmetadata: {
      LicenseShortName: { value: license }, LicenseUrl: { value: 'https://creativecommons.org/x' },
      Artist: { value: '<b>ZDF/Terra X</b>' }, Categories: { value: categories },
    },
  }],
});

test('Clips von Terra X brauchen freie Lizenz, Urheber und einen deutschen Artikel', async () => {
  const good = parseClip(clip('Blue Hole der Bahama-Inseln (CC BY 4.0)'));
  assert.equal(good.title, 'Blue Hole der Bahama-Inseln');
  assert.equal(good.about, 'Blue Hole (Geologie)');
  assert.equal(good.credit, 'ZDF/Terra X, CC BY 4.0');
  assert.equal(good.video.seconds, 92);
  assert.deepEqual(good.video.files.map(({ url }) => url.split('/').at(-1)), ['480p.vp9.webm', '360p.mpeg4.mov']);
  for (const bad of [{ license: 'Copyrighted' }, { seconds: 3000 }, { categories: 'Videos whose accuracy is questioned' }]) {
    assert.equal(parseClip(clip('X', bad)), null);
  }
  const [terrax] = createVideos({
    json: async () => ({ query: { pages: [clip('Blue Hole'), clip('Bekannt'), clip('Ohne Artikel', { usage: [] })] } }),
  }, {
    articles: async (titles) => new Map(titles.map((title) =>
      [title, { text: 'Text.', categories: ['See in Mexiko'], sourceName: 'Wikipedia', sourceUrl: 'https://de.wikipedia.org/' }])),
  });
  const cards = await terrax.load((key) => key.includes('Bekannt'));
  assert.deepEqual(cards.map(({ title, topic, video }) => [title, topic, video.about]), [['Blue Hole', 'geo', 'Blue Hole (Geologie)']]);
});

test('Planet Wissen und YouTube liefern Videokarten', () => {
  const list = parsePlanetList(`<h2 class="x"> Naturwissenschaften </h2><a href="/video-erdoel-102.html" title="Erdöl">
    <a href="/video-erdoel-102.html"><h2>Mittelalter</h2><a href="/sendungen/wdr/hanse-kurz-erklaert-100.html"><a href="/video/">`);
  assert.deepEqual(list.map(({ url, topic }) => [url.split('/').at(-1), topic]),
    [['video-erdoel-102.html', 'natur'], ['hanse-kurz-erklaert-100.html', 'gesch']]);
  const page = (host) => `<meta name="Author" content="Eva Muster"/><meta property="og:title" content="Erdöl"/>
    <meta property="og:description" content="Erdöl ist &#034;schwarz&#034;."/><meta property="video:duration" content="99"/>
    <a class="button" href="//${host}/clip.mp4">`;
  const card = parsePlanetClip(page('wdrmedien-a.akamaihd.net'), list[0]);
  assert.equal(card.text, 'Erdöl ist "schwarz".');
  assert.match(card.credit, /^Planet Wissen\/Eva Muster/);
  assert.equal(card.video.files[0].url, 'https://wdrmedien-a.akamaihd.net/clip.mp4');
  assert.equal(parsePlanetClip(page('fremd.example'), list[0]), null);

  const entry = (id, title) => `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>2026-12-08T16:00:39+00:00</published></entry>`;
  const feed = `<feed><title>Videos</title>${entry('VAk-uyM8c0U', 'Kometen &amp; Co | Harald Lesch')}${entry('abcdefghijk', 'Human+ [Ganze Doku]')}${entry('"böse"', 'X')}</feed>`;
  assert.deepEqual(parseChannel(feed, 'lesch').map(({ title, published, sourceUrl }) => [title, published, sourceUrl]), [
    ['Kometen & Co', '2026-12-08', 'https://www.youtube.com/watch?v=VAk-uyM8c0U'],
  ]);
  for (const { form, channel, topic } of Object.values(SOURCES)) {
    assert.ok(form !== 'youtube' || (/^UC[\w-]{22}$/.test(channel) && topic in TOPICS));
  }
});

test('heise liefert Überschrift, Anriss und Link, aber keine Bilder und keine Werbung', () => {
  const entry = (title, summary = 'Sie fliegt weiter. ') => `<entry><title type="html"><![CDATA[${title}]]></title><id>http://heise.de/-1157</id>
    <published>2026-12-11T10:00:00+01:00</published><link href="https://www.heise.de/news/X-1157.html?wt_mc=rss"/>
    <summary type="html"><![CDATA[${summary}]]></summary><content><![CDATA[<img src="https://www.heise.de/a.jpg">]]></content></entry>`;
  const cards = parseHeise(entry('NASA: Voyager 1 &amp; ihre Daten') + entry('heise-Angebot: Kurs') + entry('KI-Update kompakt: X') + entry('Leer', ''));
  assert.deepEqual(cards.map(({ title, text, topic, published, sourceUrl, imageUrl }) => [title, text, topic, published, sourceUrl, imageUrl]), [
    ['NASA: Voyager 1 & ihre Daten', 'Sie fliegt weiter.', 'weltraum', '2026-12-11', 'https://www.heise.de/news/X-1157.html', undefined],
  ]);
  assert.equal(headlineTopic('KI findet neue Moleküle'), 'it');
  assert.equal(headlineTopic('Radlader fährt auf zwei Rädern'), 'tech');
});

test('ESO-Karten brauchen den vollständigen Bildnachweis und Text ohne KI', async () => {
  const item = (id, path = `germany/images/${id}`) => `<item><title>Galaxie ${id}</title><link>https://www.eso.org/public/${path}/</link>
    <description>&lt;img src="x"&gt;&lt;p&gt;Eine &lt;a href="y"&gt;Galaxie&lt;/a&gt; [1] leuchtet.&lt;/p&gt;&lt;h3&gt;Links&lt;/h3&gt;</description>
    <pubDate>Mon, 05 Oct 2026 06:00:00 +0200</pubDate><enclosure url="https://cdn.eso.org/images/screen/${id}.jpg" length="1" type="image/jpeg"></enclosure></item>`;
  const asked = [];
  const [, eso] = createNews({
    text: async (url) => {
      asked.push(url);
      if (url.endsWith('potw/feed/')) return item('potw2640a') + item('potw2639a') + item('potw2638a') + item('potw2643a', 'videos/potw2643a');
      if (url.endsWith('news/feed/')) return '';
      const human = url.includes('2638') ? '' : 'This material is <strong>not</strong> AI generated';
      return `<div class="credit"><p>ALMA/<a href="x">J. Koda</a></p></div>${human}`;
    },
  });
  const cards = await eso.load((key) => key.includes('potw2639a'));
  assert.deepEqual(cards.map(({ title, text, credit, topic, published }) => [title, text, credit, topic, published]), [
    ['Galaxie potw2640a', 'Eine Galaxie leuchtet.', 'ALMA/J. Koda, CC BY 4.0', 'weltraum', '2026-10-05'],
  ]);
  assert.ok(!asked.some((url) => url.includes('potw2639a')));
});

test('Alte Meldungen verschwinden, außer jemand hat sie gesehen', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  const db = tempDatabase(t);
  const [old, seen, fresh] = [1, 2, 3].map(() => addCard(db, { source: 'heise' }));
  db.exec(`UPDATE cards SET published = CASE id WHEN ${fresh} THEN '2026-12-20' ELSE '2026-11-01' END`);
  db.prepare("INSERT INTO card_states (profile_id, card_id, seen_at) VALUES (1, ?, '2026-11-02T00:00:00Z')").run(seen);
  const none = async () => [];
  await createRefill({
    db, now: () => new Date(2026, 11, 23), wikidata: { factNames: [], lists: [] },
    wikipedia: { lists: [], awardedArticles: none, teasers: none, onThisDay: none, articles: async () => new Map() },
  }).run();
  const left = db.prepare('SELECT id FROM cards ORDER BY id').all().map(({ id }) => id);
  assert.ok(!left.includes(old));
  assert.ok(left.includes(seen) && left.includes(fresh));
});
