import { SOURCES } from '../../public/topics.js';
import { htmlToText, shorten } from './text.js';

const HEISE = 'https://www.heise.de/rss/heise-Rubrik-Wissen-atom.xml';
const ESO = 'https://www.eso.org/public/germany';
const TEXT_LIMIT = 420;

// Die Meldungen von heise haben kein Thema. Es gilt die erste passende Regel, sonst Technologie.
const HEADLINE_RULES = [
  ['weltraum', /raumfahrt|raumsonde|rakete|satellit|weltraum|\b(NASA|ESA|ESO|ISS|SpaceX|Starship)\b|astronaut|astronom|asteroid|galaxie|planet(?!arisch)|\bmars|\bmond\b|kosm|teleskop|\bstern/i],
  ['it', /\bKI\b|\bKI-|\bAI\b|\bGPT|OpenAI|Anthropic|software|algorithm|computer|chatbot|malware|virus zielt|programmier|sprachmodell/i],
  ['medizin', /medizin|patient|krank|krebs|impf|arznei|viren|virus|grippe|\barzt|ärzt|gehirn/i],
  ['wetter', /klima|treibhaus|golfstrom|wetter|\bCO2|CO₂/i],
  ['natur', /physik|chemi|protein|(?<!\p{L})gen(e|en|om)?(?!\p{L})|supraleit|teilchen|\bfusion|kernfusion|quanten|biolog|material\b|fliegen/iu],
];

export const headlineTopic = (text) => HEADLINE_RULES.find(([, rule]) => rule.test(text))?.[0] ?? 'tech';

const read = (xml, tag) => xml.match(new RegExp(`<${tag}\\b[^>]*>(.*?)</${tag}>`, 's'))?.[1]
  .replace(/^\s*<!\[CDATA\[(.*?)\]\]>\s*$/s, '$1') ?? '';
const plain = (html) => htmlToText(html) ?? '';
const link = (url) => url?.split('?')[0];

/** Überschrift und Anriss mit Link, so wie heise es anderen Seiten erlaubt. Bilder sind ausgenommen. */
export function parseHeise(xml) {
  return [...xml.matchAll(/<entry>(.*?)<\/entry>/gs)].map(([, entry]) => {
    const title = plain(read(entry, 'title'));
    const text = plain(read(entry, 'summary'));
    const url = link(entry.match(/<link href="(https:\/\/www\.heise\.de\/[^"]+)"/)?.[1]);
    const id = read(entry, 'id').match(/\d+$/)?.[0];
    if (!title || !text || !url || !id || SOURCES.heise.skip.test(title)) return null;
    return {
      sourceKey: `heise:${id}`,
      topic: headlineTopic(`${title} ${text}`),
      title,
      text,
      published: read(entry, 'published').slice(0, 10),
      sourceName: 'heise online',
      sourceUrl: url,
    };
  }).filter(Boolean);
}

/** Liest einen Feed der ESO, nur Einträge mit deutschem Text und Bild. */
function parseEso(xml) {
  return [...xml.matchAll(/<item>(.*?)<\/item>/gs)].map(([, item]) => {
    const title = plain(read(item, 'title'));
    const url = read(item, 'link');
    const image = item.match(/<enclosure url="(https:\/\/cdn\.eso\.org\/images\/screen\/(\w+)\.jpg)"/);
    // Der Text ist doppelt verpackt. Ab der ersten Zwischenüberschrift folgen nur noch Fußnoten und Links.
    const html = plain(read(item, 'description').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<h3>.*/s, ''));
    const text = shorten(plain(html).replace(/ ?\[\d+\]/g, ''), TEXT_LIMIT);
    if (!title || !text || !image || !url.startsWith(`${ESO}/`) || SOURCES.eso.skip.test(title)) return null;
    return {
      sourceKey: `eso:${image[2]}`,
      topic: 'weltraum',
      title,
      text,
      published: new Date(read(item, 'pubDate')).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }),
      imageUrl: image[1],
      imagePage: `${ESO}/images/${image[2]}/`,
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
      sourceName: `ESO, „${title}“, CC BY 4.0, gekürzt`,
      sourceUrl: url,
    };
  }).filter(Boolean);
}

export function createNews(http) {
  async function loadEso(isKnown) {
    const cards = [];
    for (const feed of ['news/feed/', 'images/potw/feed/']) {
      for (const { imagePage, ...card } of parseEso(await http.text(`${ESO}/${feed}`))) {
        if (isKnown(card.sourceKey)) continue;
        // Nur die Bildseite nennt den vorgeschriebenen Nachweis und ob KI beteiligt war.
        const page = await http.text(imagePage);
        const credit = plain(page.match(/<div class="credit">(.*?)<\/div>/s)?.[1] ?? '');
        if (!credit || !/not<\/strong> AI generated/.test(page)) continue;
        cards.push({ ...card, credit: `${credit}, CC BY 4.0` });
      }
    }
    return cards;
  }

  return [
    { id: 'heise', load: async () => parseHeise(await http.text(HEISE)) },
    { id: 'eso', load: loadEso },
  ];
}
