export const SPARQL = 'https://query.wikidata.org/sparql';

/**
 * Dateinamen zu Wikidata-Objekten, je Objekt nur den besten Fund: Foto, sonst
 * Strukturformel, Logo oder Flagge.
 */
export async function filesFromWikidata(http, ids) {
  const query = `SELECT ?item ?rank ?file WHERE {
    VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
    VALUES (?property ?rank) { (wdt:P18 1) (wdt:P117 2) (wdt:P154 3) (wdt:P41 4) }
    ?item ?property ?file } ORDER BY ?rank`;
  const { results } = await http.json(`${SPARQL}?${new URLSearchParams({ format: 'json', query })}`);
  const files = new Map();
  for (const { item, file } of results.bindings) {
    const id = item.value.split('/').at(-1);
    if (!files.has(id)) files.set(id, decodeURIComponent(file.value.split('/').at(-1)).replaceAll('_', ' '));
  }
  return files;
}
