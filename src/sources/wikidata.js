import { SPARQL } from './files.js';
import { articleUrl } from './wikipedia.js';

const SOURCE = 'Wikidata (CC0)';

const GERMAN_ARTICLE = `?article schema:about ?item; schema:isPartOf <https://de.wikipedia.org/>; schema:name ?title.`;

// Ohne diesen Hinweis braucht der Dienst für große Klassen wie Filme zu lange.
const IN_ORDER = 'hint:Query hint:optimizer "None".';

const PAINTERS = [
  'Vincent van Gogh', 'Leonardo da Vinci', 'Rembrandt van Rijn', 'Jan Vermeer', 'Claude Monet', 'Edvard Munch',
  'Gustav Klimt', 'Caspar David Friedrich', 'Sandro Botticelli', 'Raffael', 'Tizian', 'Caravaggio', 'Diego Velázquez',
  'Francisco de Goya', 'Paul Cézanne', 'Paul Gauguin', 'Édouard Manet', 'Albrecht Dürer', 'Hieronymus Bosch',
  'Pieter Bruegel der Ältere', 'Jan van Eyck', 'Peter Paul Rubens', 'Eugène Delacroix', 'William Turner',
  'Pierre-Auguste Renoir', 'Edgar Degas', 'Franz Marc', 'Georges Seurat',
];

const QUERIES = {
  states: `SELECT ?item ?title ?population ?area ?capital ?capitalTitle WHERE {
    ?item wdt:P31 wd:Q3624078; wdt:P1082 ?population; wdt:P2046 ?area; wdt:P36 ?c.
    ?c rdfs:label ?capital. FILTER(LANG(?capital) = "de")
    OPTIONAL { ?capitalArticle schema:about ?c; schema:isPartOf <https://de.wikipedia.org/>; schema:name ?capitalTitle. }
    FILTER NOT EXISTS { ?item wdt:P576 [] }
    ${GERMAN_ARTICLE} }`,
  mountains: `SELECT ?item ?title ?height WHERE {
    ?item wdt:P31 wd:Q8502; wikibase:sitelinks ?links; p:P2044/psn:P2044/wikibase:quantityAmount ?height.
    FILTER(?links >= 45) ${GERMAN_ARTICLE} }`,
  elements: `SELECT ?item ?title ?symbol ?number WHERE {
    ?item wdt:P31 wd:Q11344; wdt:P246 ?symbol; wdt:P1086 ?number. ${GERMAN_ARTICLE} }`,
  launches: `SELECT ?item ?title ?date WHERE {
    ?item wdt:P619 ?date; wikibase:sitelinks ?links. FILTER(?links >= 40) ${GERMAN_ARTICLE} }`,
  events: `SELECT ?item ?title ?date WHERE {
    VALUES ?class { wd:Q178561 wd:Q131569 }
    ?item wdt:P31 ?class; wdt:P585 ?date; wikibase:sitelinks ?links. FILTER(?links >= 40) ${GERMAN_ARTICLE} }`,
  software: `SELECT ?item ?title ?date WHERE {
    VALUES ?class { wd:Q9143 wd:Q9135 wd:Q473708 }
    ?item wdt:P31 ?class; wdt:P571 ?date; wikibase:sitelinks ?links. FILTER(?links >= 40) ${GERMAN_ARTICLE} }`,
  flags: `SELECT ?item ?title ?file WHERE {
    ?item wdt:P31 wd:Q3624078; wdt:P41 ?file. FILTER NOT EXISTS { ?item wdt:P576 [] } ${GERMAN_ARTICLE} }`,
  paintings: `SELECT ?item ?title ?who ?file WHERE {
    VALUES ?who { ${PAINTERS.map((name) => `"${name}"@de`).join(' ')} }
    ?painter rdfs:label ?who; wdt:P106 wd:Q1028181.
    ?item wdt:P170 ?painter; wdt:P31 wd:Q3305213; wikibase:sitelinks ?links; wdt:P18 ?file.
    FILTER(?links >= 10) ${GERMAN_ARTICLE} }`,
  books: `SELECT ?item ?title ?who WHERE { ${IN_ORDER}
    VALUES ?class { wd:Q7725634 wd:Q47461344 wd:Q8261 }
    ?item wdt:P31 ?class; wikibase:sitelinks ?links. FILTER(?links >= 40)
    ?item wdt:P50 ?author. ${GERMAN_ARTICLE} ?author rdfs:label ?who. FILTER(LANG(?who) = "de") }`,
  films: `SELECT ?item ?title ?date WHERE { ${IN_ORDER}
    ?item wdt:P31 wd:Q11424; wikibase:sitelinks ?links. FILTER(?links >= 70) ?item wdt:P577 ?date. ${GERMAN_ARTICLE} }`,
  games: `SELECT ?item ?title ?date WHERE { ${IN_ORDER}
    ?item wdt:P31 wd:Q7889; wikibase:sitelinks ?links. FILTER(?links >= 35) ?item wdt:P577 ?date. ${GERMAN_ARTICLE} }`,
};

// Filme und Spiele erscheinen je Land an anderen Tagen. Gefragt ist das erste Mal.
const FIRST_DATE = ['films', 'games'];

// Weltweit beachtete Themen ergänzen die Listen ausgezeichneter Artikel, damit
// der Vorrat groß bleibt. Jede Zeile: Thema, Mindestzahl an Sprachversionen, Klassen.
const NOTABLE = [
  ['it', 15, ['Q9143', 'Q9135', 'Q15836568', 'Q8366', 'Q473708', 'Q68', 'Q235557', 'Q19541', 'Q14001']],
  ['geo', 35, ['Q8502']], // Berg
  ['geo', 35, ['Q23397']], // See
  ['geo', 45, ['Q23442']], // Insel
  ['geo', 45, ['Q4022']], // Fluss
  ['geo', 20, ['Q8072', 'Q8514', 'Q34038', 'Q35509', 'Q35666']], // Vulkan, Wüste, Wasserfall, Höhle, Gletscher
  ['geo', 20, ['Q46169']], // Nationalpark
  ['natur', 25, ['Q12089225']], // Mineral
  // Sternbild, Zwergplanet, Monde, innerer Planet, planetarischer Nebel. Sterne und Galaxien sind dem Dienst zu viele.
  ['weltraum', 40, ['Q8928', 'Q2199', 'Q61702557', 'Q1972', 'Q2152', 'Q2139', 'Q1086783', 'Q3504248', 'Q13632']],
  ['weltraum', 20, ['Q26529', 'Q40218']], // Raumsonde, Raumschiff
  ['tiere', 40, ['Q55983715']], // Lebewesen mit gemeinsamem Trivialnamen
  ['urzeit', 25, ['Q23038290']], // fossiles Taxon
  ['medizin', 60, ['Q12136', 'Q112193867', 'Q929833']], // Krankheit
  ['mathe', 30, ['Q65943', 'Q24034552']], // Satz, Begriff
  ['wetter', 15, ['Q8092', 'Q8094', 'Q79602']], // Wirbelsturm, Wind, Zyklon
  ['tech', 20, ['Q15056993']], // Luftfahrzeugfamilie
  ['arch', 25, ['Q839954']], // Archäologische Stätte
  ['gesch', 35, ['Q3024240', 'Q15661340']], // historischer Staat, historische Stadt
  ['gesch', 35, ['Q198']], // Krieg
  ['mythen', 30, ['Q22989102', 'Q4271324']], // griechische Gottheit, mythische Figur
  ['sprache', 60, ['Q34770', 'Q8192', 'Q9779']], // Sprache, Schrift, Alphabet
  ['psycho', 35, ['Q12135', 'Q175854', 'Q9415']], // psychische Störung, Phobie, Emotion
  ['wirtschaft', 60, ['Q4830453', 'Q891723', 'Q6881511']], // Unternehmen
  ['wirtschaft', 45, ['Q8142']], // Währung
  ['kunst', 20, ['Q3305213']], // Gemälde
  ['kunst', 30, ['Q32880', 'Q968159']], // Baustil, Kunstströmung
  ['bau', 35, ['Q11303', 'Q12518', 'Q16560', 'Q23413', 'Q12280']], // Wolkenkratzer, Turm, Palast, Burg, Brücke
  ['musik', 25, ['Q110295396', 'Q34379']], // Musikinstrument
  ['musik', 45, ['Q482994', 'Q105543609', 'Q188451']], // Album, Komposition, Genre
  ['film', 60, ['Q11424']], // Film
  ['film', 50, ['Q5398426']], // Fernsehserie
  ['lit', 45, ['Q7725634', 'Q8261', 'Q47461344']], // literarisches Werk, Roman
  ['spiele', 35, ['Q7889', 'Q11410', 'Q131436']], // Videospiel, Spiel, Brettspiel
  ['essen', 25, ['Q746549', 'Q2095', 'Q10943', 'Q154', 'Q1778821']], // Gericht, Nahrung, Käse, alkoholisches Getränk
  ['sport', 30, ['Q31629', 'Q349', 'Q18608583']], // Sportart, wiederkehrende Sportveranstaltung
  ['auto', 25, ['Q3231690', 'Q786820', 'Q59773381']], // Automodell, Automobilhersteller
  // Mit Erfinder, sonst wäre jedes Gerät dabei: Erfindung, Marke, Warenzeichen, Gerät, Werkzeug …
  ['erfindung', 12, ['Q12579633', 'Q431289', 'Q167270', 'Q63981612', 'Q11019', 'Q39546', 'Q1183543', 'Q2424752', 'Q11016'], 'P31', '?item wdt:P61 [].'],
  // Personen nach Tätigkeit: Naturwissenschaft und Mathematik, Entdecker und Erfinder, Malerei, Dichtung, Musik.
  ['personen', 100, ['Q169470', 'Q593644', 'Q864503', 'Q11063', 'Q170790'], 'P106'],
  ['personen', 100, ['Q11900058', 'Q205375'], 'P106'],
  ['personen', 130, ['Q1028181', 'Q214917', 'Q49757'], 'P106'],
  ['personen', 120, ['Q36834'], 'P106'],
  ['philo', 90, ['Q4964182'], 'P106'],
];

const notableQuery = ([, links, classes, property = 'P31', extra = ''], hint) => `SELECT DISTINCT ?title WHERE { ${hint}
  VALUES ?class { ${classes.map((id) => `wd:${id}`).join(' ')} }
  ?item wdt:${property} ?class; wikibase:sitelinks ?links. FILTER(?links >= ${links}) ${extra} ${GERMAN_ARTICLE} }`;

// Hauptstadt umstritten oder nicht gleich Regierungssitz: kein faires Rätsel.
const DISPUTED_CAPITAL = new Set(['Q801', 'Q219060', 'Q750', 'Q55', 'Q258', 'Q854', 'Q1008', 'Q962', 'Q924']);

// Flaggen, die sich höchstens im Farbton oder Seitenverhältnis unterscheiden.
const SIMILAR_FLAGS = [['Q218', 'Q657'], ['Q252', 'Q235'], ['Q32', 'Q55']];

const itemUrl = (id) => `https://www.wikidata.org/wiki/${id}`;
const cleanTitle = (title) => title.replace(/ \([^)]*\)$/, '');
const format = (value) => value.toLocaleString('de-DE');

/**
 * Fasst Zeilen je Objekt zusammen. Objekte mit widersprüchlichen Angaben
 * fallen weg: Nennt Wikidata zwei Höhen, wäre jede Lösung angreifbar.
 */
export function unambiguous(rows) {
  const items = new Map();
  for (const row of rows) {
    const known = items.get(row.id);
    if (!known) items.set(row.id, { ...row });
    else if (Object.keys(row).some((key) => known[key] !== row[key])) known.conflict = true;
  }
  return [...items.values()].filter((item) => !item.conflict);
}

/** Behält je Objekt nur das früheste Jahr. */
export function earliestYear(rows) {
  const items = new Map();
  for (const row of rows) {
    const known = items.get(row.id);
    if (!known || row.year < known.year) items.set(row.id, row);
  }
  return [...items.values()];
}

const parseRows = (json) => json.results.bindings.map((binding) => {
  const row = {};
  for (const [key, { value }] of Object.entries(binding)) {
    if (key === 'item') row.id = value.split('/').at(-1);
    else if (key === 'date') row.year = value.startsWith('-') ? NaN : Number(value.slice(0, 4));
    else if (['population', 'area', 'height', 'number'].includes(key)) row[key] = Number(value);
    else if (key === 'file') row.file = decodeURIComponent(value.split('/').at(-1)).replaceAll('_', ' ');
    else row[key] = value;
  }
  return row;
});

const random = (list, rng) => list[Math.floor(rng() * list.length)];
const shuffle = (list, rng) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

function choose(list, count, rng, accept = () => true) {
  const chosen = [];
  for (const item of shuffle(list, rng)) {
    if (accept(item, chosen)) chosen.push(item);
    if (chosen.length === count) return chosen;
  }
  return null;
}

const card = (topic, kind, key, item, fields) => ({
  topic, kind, sourceKey: `wikidata:${key}`, sourceName: SOURCE, sourceUrl: itemUrl(item.id), ...fields,
});

/** `topics` nennt die Artikel, deren Anfang bei der Auflösung als Erklärung erscheint. */
function quiz(topic, key, item, options, correct, title, text, topics = [item.title]) {
  return card(topic, 'quiz', key, item, {
    title, text, puzzle: { options, answer: options.indexOf(correct), about: item.title, topics },
  });
}

/** Rechenaufgabe: Die Lösung ist berechnet, die Quelle erklärt den Hintergrund. */
function calculated(topic, key, article, options, correct, title, text, topics = [article]) {
  return {
    topic, kind: 'quiz', sourceKey: `wikidata:${key}`, title, text,
    sourceName: `Wikipedia, „${article}“`, sourceUrl: articleUrl(article),
    puzzle: { options: options.map(String), answer: options.indexOf(correct), about: article, topics },
  };
}

const withImage = ({ imageUrl, credit, licenseUrl }, puzzle) => ({ ...puzzle, imageUrl, credit, licenseUrl });

const NAMES = ['Ada', 'Ben', 'Clara', 'David', 'Emma', 'Finn', 'Greta', 'Hugo', 'Ida', 'Jonas', 'Karla', 'Leo', 'Mira', 'Nils', 'Olga', 'Paul'];

const capitalTopics = ({ title, capitalTitle }) => [title, capitalTitle].filter(Boolean);

const prime = (index) => {
  let found = 0;
  for (let number = 2; ; number++) {
    let divisor = 2;
    while (divisor * divisor <= number && number % divisor) divisor++;
    if (divisor * divisor > number && found++ === index) return number;
  }
};
const fibonacci = (index) => {
  let [a, b] = [1, 1];
  for (let i = 0; i < index; i++) [a, b] = [b, a + b];
  return a;
};
const SEQUENCES = [
  { name: 'die Quadratzahlen', article: 'Quadratzahl', first: 1, next: (n) => n * n },
  { name: 'die Dreieckszahlen', article: 'Dreieckszahl', first: 2, next: (n) => n * (n + 1) / 2 },
  { name: 'die Primzahlen', article: 'Primzahl', first: 1, next: prime },
  { name: 'die Fibonacci-Zahlen: Jede ist die Summe der beiden davor', article: 'Fibonacci-Folge', first: 2, next: fibonacci },
  { name: 'die Kubikzahlen', article: 'Kubikzahl', first: 1, next: (n) => n ** 3 },
  { name: 'die Zweierpotenzen', article: 'Zweierpotenz', first: 1, next: (n) => 2 ** n },
];

const generators = {
  country({ states }, rng) {
    const state = random(states, rng);
    if (state.capital === state.title || DISPUTED_CAPITAL.has(state.id)) return null;
    const others = choose(states, 3, rng, (other) => other !== state);
    if (!others) return null;
    const options = shuffle([state, ...others], rng).map(({ title }) => title);
    return quiz('geo', `country:${state.id}`, state, options, state.title,
      `Zu welchem Land gehört die Hauptstadt ${state.capital}?`, `${state.capital} ist die Hauptstadt: ${state.title}.`, capitalTopics(state));
  },

  compare({ states }, rng) {
    const pair = choose(states, 2, rng, (state, [other]) => state.area > 1000
      && (!other || Math.max(state.area, other.area) >= 1.3 * Math.min(state.area, other.area)));
    if (!pair) return null;
    const [first, second] = pair;
    const larger = first.area > second.area ? first : second;
    return quiz('geo', `compare:${first.id}-${second.id}`, larger, ['Stimmt', 'Stimmt nicht'],
      larger === first ? 'Stimmt' : 'Stimmt nicht',
      `Stimmt das? Größere Fläche als ${second.title}: ${first.title}`,
      `${pair.map((state) => `${state.title}: ${format(Math.round(state.area))} km²`).join('. ')}.`, pair.map(({ title }) => title));
  },

  letters({ states, elements }, rng) {
    const [topic, words, question] = elements?.length && rng() < 0.4
      ? ['natur', elements, 'Welches chemische Element'] : ['geo', states, 'Welches Land'];
    const usable = words.filter(({ title }) => /^\p{L}{5,11}$/u.test(title));
    if (!usable.length) return null;
    const word = random(usable, rng);
    const others = choose(usable, 3, rng, (other) => other !== word
      && Math.abs(other.title.length - word.title.length) <= 1);
    const mixed = shuffle([...word.title.toUpperCase()], rng).join(' ');
    if (!others || mixed.replaceAll(' ', '') === word.title.toUpperCase()) return null;
    return quiz(topic, `letters:${word.id}`, word, shuffle([word, ...others], rng).map(({ title }) => title), word.title,
      `Buchstabensalat: ${question} steckt in ${mixed}?`, `Richtig sortiert ergibt das ${word.title}.`);
  },

  flag({ flags }, rng) {
    const flag = random(flags, rng);
    const others = choose(flags, 3, rng, (other) => other !== flag
      && !SIMILAR_FLAGS.some((pair) => pair.includes(flag.id) && pair.includes(other.id)));
    if (!others) return null;
    return withImage(flag, quiz('geo', `flag:${flag.id}`, flag, shuffle([flag, ...others], rng).map(({ title }) => title), flag.title,
      'Zu welchem Land gehört diese Flagge?', `Das ist die Flagge dieses Landes: ${flag.title}.`));
  },

  painting({ paintings }, rng) {
    const painting = random(paintings, rng);
    const others = choose([...new Set(paintings.map(({ who }) => who))], 3, rng, (who) => who !== painting.who);
    if (!others) return null;
    return withImage(painting, quiz('kunst', `painting:${painting.id}`, painting, shuffle([painting.who, ...others], rng), painting.who,
      'Wer hat dieses Bild gemalt?', `„${cleanTitle(painting.title)}“ stammt von ${painting.who}.`, [painting.title, painting.who]));
  },

  author({ books }, rng) {
    // Bei „Der Medicus (Noah Gordon)“ stünde die Lösung sonst schon in der Frage.
    const book = random(books, rng);
    const name = cleanTitle(book.title);
    if (book.who.split(' ').some((part) => part.length > 3 && name.includes(part))) return null;
    const others = choose([...new Set(books.map(({ who }) => who))], 3, rng, (who) => who !== book.who);
    if (!others) return null;
    return quiz('lit', `author:${book.id}`, book, shuffle([book.who, ...others], rng), book.who,
      `Von wem stammt „${name}“?`, `„${name}“ stammt von ${book.who}.`);
  },

  films: ({ films }, rng) => earliest('film', 'films', films, 'Welcher Film ist am ältesten?', 5, rng),
  games: ({ games }, rng) => earliest('spiele', 'games', games, 'Welches Videospiel ist am ältesten?', 3, rng),

  /** Reihenfolge aus Vergleichen. Die Hinweise verketten alle Personen, also gibt es genau eine Lösung. */
  order(_, rng) {
    const names = choose(NAMES, 5, rng); // von alt nach jung
    const hints = shuffle([0, 1, 2, 3], rng).map((index) => (rng() < 0.5
      ? `${names[index]} ist älter als ${names[index + 1]}.`
      : `${names[index + 1]} ist jünger als ${names[index]}.`));
    const [place, question] = random([[0, 'am ältesten'], [1, 'am zweitältesten'], [2, 'genau in der Mitte'], [4, 'am jüngsten']], rng);
    const wrong = choose(names, 3, rng, (name) => name !== names[place]);
    return calculated('mathe', `order:${names.join('-')}-${place}`, 'Logical', shuffle([names[place], ...wrong], rng), names[place],
      `${hints.join(' ')} Wer ist ${question}?`, `Von alt nach jung: ${names.join(', ')}.`, []);
  },

  /** Ritter sagen immer die Wahrheit, Schurken lügen immer. Gestellt wird nur, was genau eine Lösung hat. */
  knights(_, rng) {
    const [a, b] = choose(NAMES, 2, rng);
    const statements = (self, other) => [
      [`${other} ist ein Schurke.`, (me, you) => !you],
      [`${other} ist ein Ritter.`, (me, you) => you],
      ['Wir sind beide Schurken.', (me, you) => !me && !you],
      ['Wir sind vom selben Schlag.', (me, you) => me === you],
      ['Mindestens einer von uns ist ein Schurke.', (me, you) => !me || !you],
      ['Genau einer von uns ist ein Ritter.', (me, you) => me !== you],
    ];
    const [first, firstTrue] = random(statements(a, b), rng);
    const [second, secondTrue] = random(statements(b, a), rng);
    const cases = [[true, true], [true, false], [false, true], [false, false]];
    const solutions = cases.filter(([x, y]) => firstTrue(x, y) === x && secondTrue(y, x) === y);
    if (solutions.length !== 1) return null;
    const label = ([x, y]) => (x === y ? `Beide sind ${x ? 'Ritter' : 'Schurken'}`
      : `${a} ist ${x ? 'Ritter' : 'Schurke'}, ${b} ist ${y ? 'Ritter' : 'Schurke'}`);
    const kindOf = (value) => (value ? 'wahr' : 'gelogen');
    const [x, y] = solutions[0];
    return calculated('mathe', `knights:${a}-${b}-${first}-${second}`, 'Ritter und Knappen', cases.map(label), label([x, y]),
      `Ritter sagen immer die Wahrheit, Schurken lügen immer. ${a}: „${first}“ ${b}: „${second}“ Wer ist was?`,
      `${label([x, y])}. Nur so passt alles: Der Satz von ${a} ist ${kindOf(x)}, der von ${b} ist ${kindOf(y)}.`, []);
  },

  hex(_, rng) {
    const answer = 17 + Math.floor(rng() * 239);
    const wrong = choose([answer + 16, answer - 16, answer + 1, answer - 1, answer + 10, answer - 10], 3, rng, (value) => value > 0);
    const [high, low] = [Math.floor(answer / 16), answer % 16];
    return calculated('it', `hex:${answer}`, 'Hexadezimalsystem', shuffle([answer, ...wrong], rng), answer,
      `Welche Zahl ist hexadezimal ${answer.toString(16).toUpperCase()}?`,
      `${high} × 16 + ${low} = ${answer}. Im Hexadezimalsystem stehen A bis F für 10 bis 15.`);
  },

  sequence(_, rng) {
    const { name, article, next, first } = random(SEQUENCES, rng);
    const start = first + Math.floor(rng() * 5);
    const shown = [0, 1, 2, 3, 4].map((step) => next(start + step));
    const answer = next(start + 5);
    const step = Math.max(2, Math.round((answer - shown[4]) / 3));
    const wrong = choose([answer + step, answer - step, answer + 2 * step, answer + 1, answer - 1], 3, rng, (value) => value > shown[4]);
    if (!wrong) return null;
    return calculated('mathe', `sequence:${article}-${start}`, article, shuffle([answer, ...wrong], rng), answer,
      `Wie geht es weiter? ${shown.join(', ')}, …`, `Als Nächstes kommt ${answer}. Das sind ${name}.`);
  },

  capital({ states }, rng) {
    const state = random(states, rng);
    if (state.capital === state.title || DISPUTED_CAPITAL.has(state.id)) return null;
    const others = choose(states, 3, rng, (other) => other !== state && other.capital !== other.title);
    if (!others) return null;
    const options = shuffle([state, ...others], rng).map(({ capital }) => capital);
    return quiz('geo', `capital:${state.id}`, state, options, state.capital,
      `Hauptstadt gesucht: ${state.title}`, `Die Hauptstadt ist ${state.capital}.`, capitalTopics(state));
  },

  // Der Abstand muss groß genug sein, damit neuere Zahlen die Antwort nicht kippen.
  population: ({ states }, rng) => largest(states, 'population', 'Wo leben die meisten Menschen?',
    (state) => `${state.title}: ${format(state.population)}`, rng),
  area: ({ states }, rng) => largest(states, 'area', 'Welches Land hat die größte Fläche?',
    (state) => `${state.title}: ${format(Math.round(state.area))} km²`, rng),

  mountain({ mountains }, rng) {
    const mountain = random(mountains, rng);
    const height = Math.round(mountain.height);
    if (height < 300 || height > 8900) return null;
    return card('geo', 'guess', `height:${mountain.id}`, mountain, {
      title: `Wie hoch ist dieser Berg: ${cleanTitle(mountain.title)}?`,
      text: `${cleanTitle(mountain.title)} ist ${format(height)} Meter hoch.`,
      puzzle: { min: 0, max: 9000, step: 50, start: 4500, answer: height, unit: 'm', about: mountain.title },
    });
  },

  element({ elements }, rng) {
    const element = random(elements, rng);
    if (element.number > 118) return null;
    const others = choose(elements, 3, rng, (other) => other !== element && other.number <= 118);
    if (!others) return null;
    const options = shuffle([element, ...others], rng).map(({ title }) => cleanTitle(title));
    return quiz('natur', `element:${element.id}`, element, options, cleanTitle(element.title),
      `Welches Element hat das Symbol ${element.symbol}?`,
      `${element.symbol} steht für ${cleanTitle(element.title)}, das Element mit der Ordnungszahl ${element.number}.`);
  },

  launch: ({ launches }, rng) => year('weltraum', 'launch', launches, (name) => `In welchem Jahr startete diese Mission: ${name}?`,
    (_, value) => `Der Start war im Jahr ${value}.`, rng),

  launchOrder: ({ launches }, rng) => earliest('weltraum', 'launches', launches, 'Was flog zuerst ins All?', 4, rng),
  software: ({ software }, rng) => earliest('it', 'software', software, 'Was gab es zuerst?', 5, rng),
  events: ({ events }, rng) => earliest('gesch', 'events', events, 'Was geschah zuerst?', 30, rng),

  bits(_, rng) {
    const answer = 3 + Math.floor(rng() * 252);
    const parts = [128, 64, 32, 16, 8, 4, 2, 1].filter((bit) => answer & bit);
    return {
      topic: 'it', kind: 'bits', sourceKey: `bits:${answer}`,
      title: `Stell mit acht Bits die Zahl ${answer} ein`,
      text: `${parts.join(' + ')} = ${answer}, binär also ${answer.toString(2).padStart(8, '0')}. Mit acht Bits kommst du bis 255.`,
      puzzle: { answer },
    };
  },
};

function largest(states, field, title, line, rng) {
  const chosen = choose(states, 4, rng, (state, others) => state[field] > (field === 'area' ? 1000 : 500_000)
    && others.every((other) => Math.max(state[field], other[field]) >= 1.4 * Math.min(state[field], other[field])));
  if (!chosen) return null;
  const sorted = chosen.toSorted((a, b) => b[field] - a[field]);
  return quiz('geo', `${field}:${chosen.map(({ id }) => id).sort().join('-')}`, sorted[0],
    chosen.map((state) => state.title), sorted[0].title, title, `${sorted.map(line).join('. ')}.`, sorted.map((state) => state.title));
}

function earliest(topic, key, items, title, gap, rng) {
  // „Windows Server 2019“ oder „Schlacht bei Mohács (1526)“ verraten die Lösung.
  const fair = items.filter((item) => !/\d{2}/.test(cleanTitle(item.title)));
  const chosen = choose(fair, 4, rng, (item, others) => item.year > 0
    && others.every((other) => Math.abs(item.year - other.year) >= gap));
  if (!chosen) return null;
  const sorted = chosen.toSorted((a, b) => a.year - b.year);
  return quiz(topic, `${key}:${chosen.map(({ id }) => id).sort().join('-')}`, sorted[0],
    chosen.map((item) => cleanTitle(item.title)), cleanTitle(sorted[0].title), title,
    `${sorted.map((item) => `${item.year}: ${cleanTitle(item.title)}`).join('. ')}.`, sorted.map((item) => item.title));
}

function year(topic, key, items, title, text, rng) {
  const item = random(items, rng);
  if (!(item.year >= 1957)) return null;
  const name = cleanTitle(item.title);
  return card(topic, 'guess', `${key}:${item.id}`, item, {
    title: title(name),
    text: text(name, item.year),
    puzzle: { min: 1955, max: new Date().getFullYear(), step: 1, start: 1990, answer: item.year, year: true, about: item.title },
  });
}

// Welche Tabelle ein Rätsel braucht. Was hier fehlt, wird nur berechnet.
const NEEDS = {
  country: 'states', compare: 'states', letters: 'states', capital: 'states', population: 'states', area: 'states',
  mountain: 'mountains', element: 'elements', launch: 'launches', launchOrder: 'launches',
  software: 'software', events: 'events',
  flag: 'flags', painting: 'paintings', author: 'books', films: 'films', games: 'games',
};

export const PUZZLE_TYPES = Object.keys(generators);

/** Baut ein Rätsel aus geprüften Tabellen oder liefert null, wenn die Auswahl nicht passt. */
export function makePuzzle(type, facts, rng = Math.random) {
  const needed = NEEDS[type];
  if (needed && !facts[needed]?.length) return null;
  return generators[type](facts, rng);
}

export function createWikidata(http, { images }) {
  const sparql = async (query) =>
    parseRows(await http.json(`${SPARQL}?${new URLSearchParams({ format: 'json', query })}`));

  // Nur gemeinfreie Bilder: Ihr Nachweis darf erst mit der Lösung erscheinen, denn er verrät sie oft.
  async function addImages(rows) {
    const found = await images(rows.map(({ file }) => file));
    return rows.flatMap(({ file, ...row }) => {
      const image = found.get(file);
      return image?.isFree ? [{ ...row, imageUrl: image.imageUrl, credit: image.credit, licenseUrl: image.licenseUrl }] : [];
    });
  }

  return {
    factNames: Object.keys(QUERIES),
    async facts(name) {
      const rows = await sparql(QUERIES[name]);
      const clear = unambiguous(FIRST_DATE.includes(name) ? earliestYear(rows) : rows);
      return clear[0]?.file ? addImages(clear) : clear;
    },
    lists: NOTABLE.map((entry) => ({
      id: `wikidata:${entry[2][0]}`,
      topic: entry[0],
      async load() {
        // Für Klassen mit Hunderttausenden Einträgen, etwa Berge, ist die eigene Reihenfolge des Dienstes schneller.
        const rows = await sparql(notableQuery(entry, IN_ORDER)).catch(() => sparql(notableQuery(entry, '')));
        return rows.map(({ title }) => title);
      },
    })),
  };
}
