import { articleUrl } from './wikipedia.js';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const SOURCE = 'Wikidata (CC0)';

const GERMAN_ARTICLE = `?article schema:about ?item; schema:isPartOf <https://de.wikipedia.org/>; schema:name ?title.`;

const QUERIES = {
  states: `SELECT ?item ?title ?population ?area ?capital WHERE {
    ?item wdt:P31 wd:Q3624078; wdt:P1082 ?population; wdt:P2046 ?area; wdt:P36 ?c.
    ?c rdfs:label ?capital. FILTER(LANG(?capital) = "de")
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
};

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
  ['natur', 25, ['Q318', 'Q523']], // Galaxie, Stern
  ['tech', 20, ['Q26529', 'Q40218']], // Raumsonde, Raumschiff
  ['tech', 20, ['Q15056993']], // Luftfahrzeugfamilie
  ['gesch', 25, ['Q839954']], // Archäologische Stätte
  ['gesch', 35, ['Q3024240', 'Q15661340']], // historischer Staat, historische Stadt
  ['gesch', 35, ['Q198']], // Krieg
];

const notableQuery = (links, classes) => `SELECT DISTINCT ?title WHERE {
  VALUES ?class { ${classes.map((id) => `wd:${id}`).join(' ')} }
  ?item wdt:P31 ?class; wikibase:sitelinks ?links. FILTER(?links >= ${links}) ${GERMAN_ARTICLE} }`;

// Hauptstadt umstritten oder nicht gleich Regierungssitz: kein faires Rätsel.
const DISPUTED_CAPITAL = new Set(['Q801', 'Q219060', 'Q750', 'Q55', 'Q258', 'Q854', 'Q1008', 'Q962', 'Q924']);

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

const parseRows = (json) => json.results.bindings.map((binding) => {
  const row = {};
  for (const [key, { value }] of Object.entries(binding)) {
    if (key === 'item') row.id = value.split('/').at(-1);
    else if (key === 'date') row.year = value.startsWith('-') ? NaN : Number(value.slice(0, 4));
    else if (['population', 'area', 'height', 'number'].includes(key)) row[key] = Number(value);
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

function quiz(topic, key, item, options, correct, title, text) {
  return card(topic, 'quiz', key, item, {
    title, text, puzzle: { options, answer: options.indexOf(correct), about: item.title },
  });
}

/** Rechenaufgabe: Die Lösung ist berechnet, die Quelle erklärt den Hintergrund. */
function calculated(topic, key, article, options, correct, title, text) {
  return {
    topic, kind: 'quiz', sourceKey: `wikidata:${key}`, title, text,
    sourceName: `Wikipedia, „${article}“`, sourceUrl: articleUrl(article),
    puzzle: { options: options.map(String), answer: options.indexOf(correct), about: article },
  };
}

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
      `Zu welchem Land gehört die Hauptstadt ${state.capital}?`, `${state.capital} ist die Hauptstadt: ${state.title}.`);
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
      `${pair.map((state) => `${state.title}: ${format(Math.round(state.area))} km²`).join('. ')}.`);
  },

  letters({ states }, rng) {
    const usable = states.filter(({ title }) => /^\p{L}{5,11}$/u.test(title));
    if (!usable.length) return null;
    const state = random(usable, rng);
    const others = choose(usable, 3, rng, (other) => other !== state
      && Math.abs(other.title.length - state.title.length) <= 1);
    const mixed = shuffle([...state.title.toUpperCase()], rng).join(' ');
    if (!others || mixed.replaceAll(' ', '') === state.title.toUpperCase()) return null;
    return quiz('geo', `letters:${state.id}`, state, shuffle([state, ...others], rng).map(({ title }) => title), state.title,
      `Buchstabensalat: Welches Land steckt in ${mixed}?`, `Richtig sortiert ergibt das ${state.title}.`);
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
    return calculated('natur', `sequence:${article}-${start}`, article, shuffle([answer, ...wrong], rng), answer,
      `Wie geht es weiter? ${shown.join(', ')}, …`, `Als Nächstes kommt ${answer}. Das sind ${name}.`);
  },

  capital({ states }, rng) {
    const state = random(states, rng);
    if (state.capital === state.title || DISPUTED_CAPITAL.has(state.id)) return null;
    const others = choose(states, 3, rng, (other) => other !== state && other.capital !== other.title);
    if (!others) return null;
    const options = shuffle([state, ...others], rng).map(({ capital }) => capital);
    return quiz('geo', `capital:${state.id}`, state, options, state.capital,
      `Hauptstadt gesucht: ${state.title}`, `Die Hauptstadt ist ${state.capital}.`);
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

  launch: ({ launches }, rng) => year('tech', 'launch', launches, (name) => `In welchem Jahr startete diese Mission: ${name}?`,
    (_, value) => `Der Start war im Jahr ${value}.`, rng),

  launchOrder: ({ launches }, rng) => earliest('tech', 'launches', launches, 'Was flog zuerst ins All?', 4, rng),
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
    chosen.map((state) => state.title), sorted[0].title, title, `${sorted.map(line).join('. ')}.`);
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
    `${sorted.map((item) => `${item.year}: ${cleanTitle(item.title)}`).join('. ')}.`);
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
};

export const PUZZLE_TYPES = Object.keys(generators);

/** Baut ein Rätsel aus geprüften Tabellen oder liefert null, wenn die Auswahl nicht passt. */
export function makePuzzle(type, facts, rng = Math.random) {
  const needed = NEEDS[type];
  if (needed && !facts[needed]?.length) return null;
  return generators[type](facts, rng);
}

export function createWikidata(http) {
  const sparql = async (query) =>
    parseRows(await http.json(`${ENDPOINT}?${new URLSearchParams({ format: 'json', query })}`));
  return {
    factNames: Object.keys(QUERIES),
    facts: async (name) => unambiguous(await sparql(QUERIES[name])),
    notableCount: NOTABLE.length,
    async notableArticles(index) {
      const [topic, links, classes] = NOTABLE[index];
      return (await sparql(notableQuery(links, classes))).map(({ title }) => ({ title, topic }));
    },
  };
}
