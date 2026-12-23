import { VIDEO_SOURCES } from '../../public/topics.js';
import { htmlToText, shorten } from './text.js';
import { topicOfCategories } from './topics.js';
import { BATCH_SIZE } from './wikipedia.js';

// Von hier spielt der Browser die Videos ab, und erst nach einem Tipp.
export const VIDEO_HOSTS = ['https://upload.wikimedia.org', 'https://wdrmedien-a.akamaihd.net'];

const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const CLIPS = 'Category:Videos by Terra X in German';
const MAX_SECONDS = 5 * 60;
const DISPUTED = /accuracy|disputed|questioned/i;

const PLANET = 'https://www.planet-wissen.de';
const PLANET_LIST = `${PLANET}/sendungen/uebersicht-sekunden-videos-100.html`;
const PLANET_LICENSE = `${PLANET}/sendungen/planet-wissen-cc-clips-nutzung-100.html`;
const PLANET_TOPICS = { 'Kunst und Literatur': 'kunst', Politik: 'wirtschaft', Naturwissenschaften: 'natur' };
const LITERATURE = /Schriftsteller|Dichter|Gedicht|Roman(?:e|en)?\b/;

const plain = (html) => htmlToText(html ?? '') ?? '';
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Adresse nur, wenn die Sicherheitsregeln der Seite das Abspielen erlauben. */
const playable = (url) => VIDEO_HOSTS.some((host) => url.startsWith(`${host}/`));

/** Liest eine Datei aus Wikimedia Commons, null bei ungeeigneten. */
export function parseClip({ title, videoinfo, globalusage = [] }) {
  const info = videoinfo?.[0];
  const name = title.replace(/^[^:]+:/, '').replace(/\.\w+$/, '').replace(/ ?\(CC[^)]*\)$/, '');
  const articles = globalusage.map((usage) => usage.title.replaceAll('_', ' '));
  const meta = (key) => info?.extmetadata?.[key]?.value ?? '';
  const license = meta('LicenseShortName');
  const artist = plain(meta('Attribution') || meta('Artist'));
  if (/^Interview\b/.test(name)) return null;
  if (!/^CC BY(-SA)? \d/.test(license) || !artist || !meta('LicenseUrl')) return null;
  if (!(info.duration > 0 && info.duration <= MAX_SECONDS) || DISPUTED.test(meta('Categories'))) return null;
  const versions = ['720p.vp9.webm', '480p.vp9.webm', '1080p.vp9.webm', '360p.mpeg4.mov']
    .map((key) => info.derivatives?.find(({ transcodekey }) => transcodekey === key)).filter(Boolean);
  // Die zweite Fassung ist für Browser, die mit der ersten nichts anfangen können.
  const files = [...new Set([versions[0], versions.at(-1)])].filter((file) => file && playable(file.src));
  if (!files.length) return null;
  return {
    sourceKey: `commons:${title}`,
    title: name,
    // Zeigen mehrere Artikel den Clip, passt der am besten, den sein Titel nennt.
    about: articles.find((article) => name.includes(article.replace(/ \(.*/, ''))) ?? articles[0],
    imageUrl: info.thumburl?.split('?')[0],
    credit: `${artist}, ${license}`,
    licenseUrl: meta('LicenseUrl'),
    sourceName: 'Wikimedia Commons',
    sourceUrl: info.descriptionurl,
    video: {
      source: 'terrax',
      seconds: Math.round(info.duration),
      files: files.map(({ src, type }) => ({ url: src, type })),
    },
  };
}

/** Liest die Übersicht der freien Clips von Planet Wissen mit der Rubrik als Thema. */
export function parsePlanetList(html) {
  const clips = new Map();
  let topic = 'gesch';
  for (const [, heading, path] of html.matchAll(/<h2\b[^>]*>(.*?)<\/h2>|<a href="(\/(?:sendungen\/wdr\/)?[^"]*(?:video-|-kurz-erklaert)[^"]*\.html)"/gs)) {
    if (heading !== undefined) topic = PLANET_TOPICS[plain(heading)] ?? 'gesch';
    else if (!clips.has(path)) clips.set(path, topic);
  }
  return [...clips].map(([path, clipTopic]) => ({ url: PLANET + path, topic: clipTopic }));
}

/** Liest die Seite eines Clips, null ohne Datei zum Abspielen. */
export function parsePlanetClip(html, { url, topic }) {
  const meta = (name) => plain(html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1]);
  const file = html.match(/href="(?:https?:)?(\/\/[^"]+\.mp4)"/)?.[1];
  const text = shorten(meta('og:description'), 380);
  const title = meta('og:title');
  const author = meta('Author') || 'WDR';
  if (!file || !playable(`https:${file}`) || !text || !title) return null;
  return {
    sourceKey: `planet:${url}`,
    topic: LITERATURE.test(text) ? 'lit' : topic,
    title,
    text,
    imageUrl: meta('og:image'),
    credit: `Planet Wissen/${author === 'planetwissen.de' ? 'WDR' : author}, CC-Lizenz laut Abspann`,
    licenseUrl: PLANET_LICENSE,
    sourceName: 'Planet Wissen (WDR)',
    sourceUrl: url,
    video: { source: 'planet', seconds: Number(meta('video:duration')) || null, files: [{ url: `https:${file}`, type: 'video/mp4' }] },
  };
}

/** Liest den öffentlichen Feed eines YouTube-Kanals. */
export function parseChannel(xml, source) {
  const { name, topic, skip } = VIDEO_SOURCES[source];
  return [...xml.matchAll(/<entry>(.*?)<\/entry>/gs)].map(([, entry]) => {
    const read = (tag) => plain(entry.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]);
    const id = read('yt:videoId');
    const title = read('title');
    if (!/^[\w-]{11}$/.test(id) || !title || skip?.test(title)) return null;
    const day = new Date(read('published')).toLocaleDateString('de-DE', { dateStyle: 'long', timeZone: 'Europe/Berlin' });
    return {
      sourceKey: `youtube:${id}`,
      topic,
      // Dahinter wiederholen manche Kanäle nur ihren Namen.
      title: title.split(' | ')[0].trim(),
      text: `Ein Video des Kanals „${name}“ vom ${day}.`,
      imageUrl: `https://i.ytimg.com/vi/${id}/hq720.jpg`,
      sourceName: `YouTube, „${name}“`,
      sourceUrl: `https://www.youtube.com/watch?v=${id}`,
      video: { source, youtube: id },
    };
  }).filter(Boolean);
}

export function createVideos(http, wikipedia) {
  async function clips() {
    const pages = new Map();
    let next = {};
    for (let round = 0; next && round < 60; round++) {
      const result = await http.json(`${COMMONS}?${new URLSearchParams({
        action: 'query',
        format: 'json',
        formatversion: '2',
        generator: 'categorymembers',
        gcmtitle: CLIPS,
        gcmtype: 'file',
        gcmlimit: '50',
        prop: 'videoinfo|globalusage',
        viprop: 'url|size|extmetadata|derivatives',
        viurlwidth: '1280',
        viextmetadatalanguage: 'de',
        viextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Attribution|Categories',
        gusite: 'dewiki',
        gunamespace: '0',
        gulimit: '500',
        ...next,
      })}`);
      for (const page of result.query?.pages ?? []) {
        const known = pages.get(page.title);
        pages.set(page.title, {
          ...known, ...page, globalusage: [...(known?.globalusage ?? []), ...(page.globalusage ?? [])],
        });
      }
      next = result.continue;
    }
    return [...pages.values()];
  }

  /**
   * Beschreibungen gibt es in Commons meist nur auf Englisch. Text und Thema kommen daher aus dem
   * deutschen Wikipedia-Artikel, der den Clip zeigt. Clips ohne Artikel bleiben weg.
   */
  async function loadTerraX(isKnown) {
    const open = (await clips()).map(parseClip).filter((clip) => clip?.about && !isKnown(clip.sourceKey));
    const cards = [];
    for (const batch of chunks(open, BATCH_SIZE)) {
      const articles = await wikipedia.articles(batch.map((clip) => clip.about), { withImages: false });
      for (const { about, ...clip } of batch) {
        const article = articles.get(about);
        const topic = article && topicOfCategories(article.categories);
        if (!topic) continue;
        const { sourceName: textSource, sourceUrl: textUrl, text } = article;
        cards.push({ ...clip, topic, text, video: { ...clip.video, about, textSource, textUrl } });
      }
    }
    return cards;
  }

  async function loadPlanet(isKnown) {
    const cards = [];
    for (const clip of parsePlanetList(await http.text(PLANET_LIST))) {
      if (isKnown(`planet:${clip.url}`)) continue;
      const card = parsePlanetClip(await http.text(clip.url), clip);
      if (card) cards.push(card);
    }
    return cards;
  }

  // „UULF“ statt „UC“ liefert nur die normalen Videos, ohne Shorts und Livestreams.
  const loadChannel = async (source) => parseChannel(await http.text(
    `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${VIDEO_SOURCES[source].channel.slice(2)}`,
  ), source);

  const loaders = { terrax: loadTerraX, planet: loadPlanet };
  return Object.keys(VIDEO_SOURCES).map((id) => ({ id, load: loaders[id] ?? (() => loadChannel(id)) }));
}
