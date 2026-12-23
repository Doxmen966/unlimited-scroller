const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '' };
const SUPERSCRIPT = Object.fromEntries([...'0123456789+-−n'].map((char, i) => [char, [...'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻ⁿ'][i]]));
const SUBSCRIPT = Object.fromEntries([...'0123456789+-−'].map((char, i) => [char, [...'₀₁₂₃₄₅₆₇₈₉₊₋₋'][i]]));

const decode = (text) => text.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name) => {
  if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
  const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return String.fromCodePoint(code);
});

const stripTags = (html) => decode(html.replace(/<[^>]*>/g, ''));

/**
 * Macht aus HTML reinen Text. Liefert null, wenn dabei der Sinn verloren ginge,
 * zum Beispiel bei Formeln: Aus 10<sup>6</sup> darf nie „106“ werden.
 */
export function htmlToText(html) {
  if (/<math\b|class="[^"]*mwe-math/.test(html)) return null;
  let lossy = false;
  const raised = (map) => (_, content) => {
    const characters = [...stripTags(content).trim()];
    if (characters.some((char) => !(char in map))) lossy = true;
    return characters.map((char) => map[char]).join('');
  };
  const text = html
    .replace(/<(style|script)\b[^>]*>.*?<\/\1>/gs, '')
    .replace(/<!--.*?-->/gs, '')
    .replace(/<sup\b[^>]*class="[^"]*reference[^"]*"[^>]*>.*?<\/sup>/gs, '')
    .replace(/<sup\b[^>]*>(.*?)<\/sup>/gs, raised(SUPERSCRIPT))
    .replace(/<sub\b[^>]*>(.*?)<\/sub>/gs, raised(SUBSCRIPT))
    .replace(/<\/p>|<br\s*\/?>/g, ' ');
  if (lossy) return null;
  return stripTags(text)
    .replace(/[\u00ad\u200b\u2060]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ([,;.)])(?=[\s,;.)]|$)/g, '$1')
    .replace(/\( /g, '(')
    .trim();
}

const ABBREVIATION = /(?:^|[\s(„])(?:\p{L}|\d+|[IVXLCDM]+|bzw|ca|Chr|Dr|Prof|St|Nr|Mio|Mrd|Bd|Hrsg|Jh|Jhd|Jhdt|sog|engl|lat|griech|frz|franz|ital|span|russ|arab|chin|jap|dt|eigtl|vgl|evtl|inkl|max|min|geb|gest|etc|usw|Mt|Sr|Jr|Inc|Ltd|Co|bspw|ggf|urspr|wiss|bot|zool|Kap|Abb|Art|Abs|Str|Hl|hl|spp|sp|ssp|subsp|var|cf|Jan|Feb|Apr|Aug|Sept|Okt|Nov|Dez|ugs|allg|insb|insbes|österr|schweiz|altgriech|mhd|ahd|niederl|poln|tschech|ungar|türk|hebr|nördl|südl|östl|westl|v|n)\.$/u;

export function sentences(text) {
  const result = [];
  let start = 0;
  for (const match of text.matchAll(/[.!?][“")]*\s+(?=[\p{Lu}\d„])/gu)) {
    const candidate = text.slice(start, match.index + match[0].length).trim();
    // Im Zweifel nicht trennen: „1. Mai“, „v. Chr.“ oder „z. B.“ beenden keinen Satz.
    if (ABBREVIATION.test(candidate)) continue;
    const opened = (candidate.match(/\(/g) ?? []).length;
    const closed = (candidate.match(/\)/g) ?? []).length;
    if (opened > closed) continue;
    result.push(candidate);
    start = match.index + match[0].length;
  }
  const rest = text.slice(start).trim();
  if (rest) result.push(rest);
  return result;
}

/** Kürzt nur an Satzgrenzen. Der Wortlaut der Quelle bleibt unverändert. */
export function shorten(text, limit) {
  let result = '';
  for (const sentence of sentences(text)) {
    const next = result ? `${result} ${sentence}` : sentence;
    if (next.length > limit) break;
    result = next;
  }
  return /[.!?][“")]*$/.test(result) ? result : null;
}
