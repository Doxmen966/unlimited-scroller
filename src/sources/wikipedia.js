import { htmlToText, sentences, shorten } from './text.js';
import { CATEGORIES, topicOfHeading } from './topics.js';

const SITE = 'https://de.wikipedia.org';
const API = `${SITE}/w/api.php`;
const FEED_API = 'https://api.wikimedia.org/feed/v1/wikipedia/de';
const LICENSE = 'CC BY-SA 4.0';
export const BATCH_SIZE = 20;
const IMAGES_PER_REQUEST = 50; // Obergrenze der Schnittstelle

export const articleUrl = (title) => `${SITE}/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
const sourceName = (title) => `Wikipedia, „${title}“, ${LICENSE}, gekürzt`;
const plainTitle = (title) => title.replace(/ \([^)]*\)$/, '');
const attribute = (text) => htmlToText(text) ?? '';

/** Liest Artikel und Thema aus einer der Übersichtsseiten ausgezeichneter Artikel. */
export function parseAwardList(html) {
  const articles = new Map();
  let topic = null;
  const token = /<h[23]\b|<b\b[^>]*>((?:(?!<\/b>|<a ).)*)<\/b>|<a rel="mw:WikiLink"[^>]*? title="([^"]+)"/gs;
  for (const [, bold, title] of html.matchAll(token)) {
    if (title !== undefined) {
      const name = attribute(title);
      if (topic && !/^[^ ]+:[^ ]/.test(name)) articles.set(name, topic);
    } else if (bold === undefined) {
      topic = null;
    } else {
      topic = topicOfHeading(attribute(bold).replace(/:$/, ''));
    }
  }
  return [...articles].map(([name, articleTopic]) => ({ title: name, topic: articleTopic }));
}

/** Liest die Beiträge eines Monats aus dem Archiv von „Schon gewusst?“. */
export function parseTeasers(html) {
  const teasers = [];
  const box = /font-weight:\s*bold;?">\s*\d+\.\s[^<]*\d{4}\s*<\/span>(.*?)(?=font-weight:\s*bold;?">\s*\d+\.\s[^<]*\d{4}\s*<\/span>|<link rel="mw:PageProp\/Category"|$)/gs;
  for (const [, content] of html.matchAll(box)) {
    const paragraph = content.replace(/<figure\b.*?<\/figure>/gs, '').match(/<p\b[^>]*>(.*?)<\/p>/s)?.[1];
    if (!paragraph) continue;
    const links = [...paragraph.matchAll(/<a rel="mw:WikiLink"[^>]*? title="([^"]+)"/g)];
    const teaser = htmlToText(paragraph);
    // Bei mehreren Links ist unklar, zu welchem Artikel der Satz gehört.
    if (links.length !== 1 || !teaser || !/[.!?]$/.test(teaser) || teaser.length > 170) continue;
    teasers.push({ title: attribute(links[0][1]), teaser });
  }
  return teasers;
}

// Geburts- und Todestage füllen die Jahrestage, sind aber selten kurios.
const LIFE_DATE = /geboren|zur Welt|stirbt|sterben/;

/** Lautschrift stört beim Lesen, etwa „Paris (deutsch: [paˈʁiːs])“. */
export const withoutPhonetics = (text) => text
  ?.replace(/ \([^()]*\[[^()]*\)/g, '')
  .replace(/\[[^\]]*[ˈˌːʁɪʊəɐʃʒŋɔɛɾʑ][^\]]*\][,;]? ?/g, '')
  .replace(/ \(\)/g, '');

const LICENSE_OK = /^(CC BY(-SA)? \d|CC0|Public domain|Gemeinfrei|PD)/i;

function imageOf(info) {
  const meta = Object.fromEntries(Object.entries(info?.extmetadata ?? {}).map(([key, { value }]) => [key, value]));
  const license = meta.LicenseShortName ?? '';
  if (!info?.thumburl || !LICENSE_OK.test(license)) return null;
  if (!['image/jpeg', 'image/png', 'image/svg+xml', 'image/tiff'].includes(info.mime) || info.width < 500) return null;
  const isFree = !license.startsWith('CC BY');
  const artist = attribute(meta.Attribution || meta.Artist || '');
  if (!artist && !isFree) return null;
  const name = artist.length > 90 ? `${artist.slice(0, 88).trimEnd()} …` : artist || 'Urheber unbekannt';
  const licenseName = /public domain|^pd/i.test(license) ? 'gemeinfrei' : license;
  return {
    imageUrl: info.thumburl.split('?')[0],
    isFree,
    credit: `${name}, ${licenseName}`,
    licenseUrl: (isFree ? info.descriptionurl : meta.LicenseUrl) || info.descriptionurl,
  };
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const CONTEXT_LIMIT = 900;

export function pickContext(html, { shown = '', eventDate } = {}) {
  const known = new Set(sentences(shown));
  let paragraphs = [...html.matchAll(/<p\b[^>]*>(.*?)<\/p>/gs)]
    .map(([, content]) => withoutPhonetics(htmlToText(content)))
    // Nach Formeln beginnen Absätze mitten im Satz, die sind ohne sie unverständlich.
    .filter((text) => text && /^[\p{Lu}\d„(]/u.test(text) && /[.!?][“")]*$/.test(text))
    .map((text) => sentences(text).filter((sentence) => !known.has(sentence)).join(' '))
    .filter((text) => text.length >= 60);
  if (eventDate) {
    const [year, month, day] = eventDate.split('-').map(Number);
    const date = `${day}. ${MONTHS[month - 1]}`;
    const relevance = (text) => (text.includes(`${date} ${year}`) ? 2 : 0) + (text.includes(String(year)) ? 1 : 0);
    paragraphs = paragraphs.toSorted((a, b) => relevance(b) - relevance(a));
  }
  const chosen = [];
  let length = 0;
  for (const paragraph of paragraphs) {
    const text = shorten(paragraph, CONTEXT_LIMIT - length);
    if (!text) break;
    chosen.push(text);
    length += text.length;
    if (text !== paragraph || length > CONTEXT_LIMIT * 0.6) break;
  }
  return chosen;
}

const query = (parameters) =>
  `${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...parameters })}`;

export function createWikipedia(http) {
  /** Bildadresse und Nachweis zu Dateinamen. Fehlt eine Datei, ist ihre Lizenz ungeeignet. */
  async function images(files) {
    const found = new Map();
    for (let start = 0; start < files.length; start += IMAGES_PER_REQUEST) {
      for (const entry of await imageInfo(files.slice(start, start + IMAGES_PER_REQUEST))) found.set(...entry);
    }
    return found;
  }

  async function imageInfo(files) {
    const result = await http.json(query({
      prop: 'imageinfo',
      iiprop: 'url|extmetadata|mime|size',
      iiurlwidth: '1280',
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Attribution',
      titles: files.map((file) => `Datei:${file}`).join('|'),
    }));
    return (result.query?.pages ?? []).map((page) =>
      [page.title.replace(/^[^:]+:/, ''), imageOf(page.imageinfo?.[0])]);
  }

  /** Alle Artikel, die direkt in einer der Kategorien stehen. */
  async function inCategories(names) {
    const titles = new Set();
    for (const name of names) {
      const result = await http.json(query({
        list: 'categorymembers', cmtitle: `Kategorie:${name}`, cmnamespace: '0', cmlimit: '500', cmprop: 'title',
      }));
      for (const { title } of result.query?.categorymembers ?? []) {
        // Der gleichnamige Artikel erklärt nur den Begriff, Listen ergeben keine Karte.
        if (title !== name && !title.startsWith('Liste ')) titles.add(title);
      }
    }
    return [...titles];
  }

  return {
    images,

    lists: CATEGORIES.map(([topic, names]) => ({
      id: `kategorie:${topic}`, topic, load: () => inCategories(names),
    })),

    async awardedArticles() {
      const lists = [];
      for (const page of ['Exzellente', 'Lesenswerte']) {
        lists.push(...parseAwardList(await http.text(`${SITE}/wiki/Wikipedia:${page}_Artikel`)));
      }
      return lists;
    },

    teasers: async (year, month) => parseTeasers(await http.text(
      `${SITE}/wiki/Wikipedia:Hauptseite/Schon_gewusst/Archiv/${year}/${String(month).padStart(2, '0')}`,
    )),

    /** Holt Einleitung, Kategorien und Bild zu höchstens BATCH_SIZE Artikeln. */
    async articles(titles) {
      const pages = new Map();
      const aliases = new Map(titles.map((title) => [title, title]));
      const base = {
        prop: 'extracts|pageimages|pageprops|categories',
        redirects: '1',
        exintro: '1',
        exlimit: 'max',
        piprop: 'name',
        pilicense: 'free',
        pilimit: 'max',
        ppprop: 'disambiguation',
        clshow: '!hidden',
        cllimit: 'max',
        titles: titles.join('|'),
      };
      let next = {};
      for (let round = 0; next && round < 10; round++) {
        const result = await http.json(query({ ...base, ...next }));
        for (const { from, to } of [...(result.query?.normalized ?? []), ...(result.query?.redirects ?? [])]) {
          for (const [title, target] of aliases) if (target === from) aliases.set(title, to);
        }
        for (const page of result.query?.pages ?? []) {
          const known = pages.get(page.title) ?? { categories: [] };
          pages.set(page.title, {
            ...known, ...page, categories: [...known.categories, ...(page.categories ?? [])],
          });
        }
        next = result.continue;
      }
      const files = [...pages.values()].map((page) => page.pageimage?.replaceAll('_', ' ')).filter(Boolean);
      const imageByFile = await images([...new Set(files)]);

      return new Map(titles.map((title) => {
        const page = pages.get(aliases.get(title));
        if (!page || page.missing || page.pageprops?.disambiguation !== undefined) return [title, null];
        const intro = page.extract && withoutPhonetics(htmlToText(page.extract));
        const text = intro && shorten(intro, 380);
        if (!text || text.length < 80) return [title, null];
        return [title, {
          pageId: page.pageid,
          title: plainTitle(page.title),
          text,
          categories: page.categories.map((category) => category.title.replace(/^Kategorie:/, '')),
          sourceName: sourceName(page.title),
          sourceUrl: articleUrl(page.title),
          ...imageByFile.get(page.pageimage?.replaceAll('_', ' ')),
        }];
      }));
    },

    /**
     * Liefert Absätze aus dem Artikel, die auf der Karte noch nicht stehen.
     * Bei Ereignissen zuerst die Absätze, die das Datum oder das Jahr nennen.
     */
    async context(title, { shown = '', eventDate } = {}) {
      const result = await http.urgentJson(query({ prop: 'extracts', redirects: '1', titles: title }));
      return pickContext(result.query?.pages?.[0]?.extract ?? '', { shown, eventDate });
    },

    /** Von der Wikipedia ausgewählte Jahrestage eines Kalendertags. */
    async onThisDay(month, day) {
      const pad = (value) => String(value).padStart(2, '0');
      const { selected = [] } = await http.json(`${FEED_API}/onthisday/selected/${pad(month)}/${pad(day)}`);
      return selected.filter((event) => event.year > 0 && event.pages?.length).map((event) => ({
        date: `${String(event.year).padStart(4, '0')}-${pad(month)}-${pad(day)}`,
        teaser: htmlToText(event.text)?.replace(/ \((?:im )?Bild\)/, ''),
        // Orte wie „Paris“ erklären das Ereignis nicht, daher lieber die erste andere Seite.
        title: (event.pages.find((page) => !page.coordinates) ?? event.pages[0]).titles.normalized,
      })).filter(({ teaser }) => teaser && teaser.length <= 190 && !LIFE_DATE.test(teaser));
    },
  };
}
