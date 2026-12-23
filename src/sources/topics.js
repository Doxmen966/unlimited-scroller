// Zuordnung der Zwischenüberschriften auf „Wikipedia:Exzellente Artikel“ und
// „Wikipedia:Lesenswerte Artikel“. Was hier fehlt, kommt nicht in den Feed:
// Sport und Autos bewusst nicht, ebenso Kunst, Religion und reine Ortslisten.
const HEADINGS = {
  geo: [
    'Gewässer', 'Landschaften und Natursehenswürdigkeiten', 'Staaten', 'Regionen', 'Inseln',
    'Städte (weltweit)', 'Kartographie', 'Forschungsreisende',
  ],
  gesch: [
    'Geschichte einzelner Regionen', 'Ur- und Frühgeschichte, Ägyptologie und Altorientalistik', 'Antike',
    'Frühzeit außerhalb Europas und Vorderasiens', 'Frühzeit Asiens außerhalb Vorderasiens', 'Frühzeit Amerikas',
    'Mittelalter', 'Frühe Neuzeit', '18. Jahrhundert', '19. Jahrhundert', '1900–1933', '1933–1945',
    '1945 bis heute', 'Imperialismus und Deutsches Kaiserreich', 'Erster Weltkrieg', 'Zwischenkriegszeit',
    'Zeit des Nationalsozialismus', 'Zweiter Weltkrieg', 'Geschichte einzelner Städte, Regionen und Staaten',
    'Militärgeschichte', 'Historische Orte und Gebäude', 'Burgen, Festungen und Schlösser', 'Burgen und Schlösser',
  ],
  tech: [
    'Bahn', 'Schifffahrt', 'Schiffsklassen', 'Schiffe', 'Luftfahrt', 'Raumfahrt', 'Mess- und Energietechnik',
    'Fotografie', 'Werkstoffe', 'Maschinenbau', 'Elektrotechnik', 'Verfahrenstechnik', 'Fahrgeschäfte',
    'Ingenieure, Erfinder und Techniker', 'Bergbau', 'Wasserbau', 'Energietechnik', 'Handwerk',
    'Methoden, Techniken und Verfahren', 'Werkstoffkunde', 'Metallurgie', 'Brücken, Tunnel und Türme', 'Brücken',
    'Türme',
  ],
  it: ['Computer und Videospielkonsolen', 'Informations- und Kommunikationstechnik', 'Informatik'],
  natur: [
    'Persönlichkeiten der Naturwissenschaften', 'Wissenschaftsgeschichte',
    'Biologische Grundbegriffe', 'Grundbegriffe der Biologie', 'Entwicklungsbiologie und Evolutionsbiologie',
    'Anatomie und Physiologie', 'Allgemeine Ökologie, Landschaftsökologie', 'Verhaltensbiologie', 'Systematik',
    'Viren, Bakterien, Einzeller', 'Pilze', 'Pflanzen', 'Spinnentiere', 'Insekten', 'Krebstiere',
    'Weitere wirbellose Tiere', 'Sonstige Wirbellose Tiere', 'Säugetiere', 'Vögel', 'Knorpel- und Knochenfische',
    'Fische', 'Amphibien', 'Reptilien', 'Biochemie', 'Genetik und Molekularbiologie', 'Genetik, Populationsgenetik',
    'Paläontologie', 'Astronomie', 'Chemie', 'Geowissenschaften und Mineralogie', 'Geologie und Mineralogie',
    'Klimatologie', 'Meteorologie', 'Mathematik', 'Persönlichkeiten der Mathematik', 'Physik',
  ],
};

const byHeading = new Map(Object.entries(HEADINGS).flatMap(([topic, names]) => names.map((name) => [name, topic])));

export const topicOfHeading = (heading) => byHeading.get(heading) ?? null;

// Die Beiträge aus „Schon gewusst?“ haben kein Thema, wohl aber ihre Artikel
// Kategorien. Nur eindeutige Treffer zählen, der Rest wird verworfen.
const UNWANTED = /fiktiv|kryptid|sage\b|mythisch|sport|fußball|olympi|turnier|automobil|kraftfahrzeug|pkw|motorrad|rennfahrer|rennstrecke|kraftwagen|omnibus|album|lied|sänger|musik|band$|film|fernseh|schauspiel|roman\b|literatur|literarisch|erzählung|politiker|partei|pornog|mord|vergewaltig/i;

const CATEGORY_RULES = [
  ['it', /informatik|software|programmier|betriebssystem|computer|internet|algorithm|kryptolog|datenbank|netzwerkprotokoll|dateiformat|künstliche intelligenz/i],
  ['tech', /technik|raumfahrt|raumsonde|satellit|flugzeug|luftschiff|maschine|erfind|ingenieur|brücke|bauwerk aus|kraftwerk|bergwerk|leuchtturm|schiffs?typ|schiff \(|u-boot|teleskop|tunnel|seilbahn|messgerät|werkstoff|talsperre/i],
  ['natur', /astronom|physik|chemi|biolog|botanik|zoolog|geolog|mineral|vögel|vogel|käfer|falter|insekt|spinne|säugetier|fische|pilz|pflanze|gewächse|echsen|schlangen|frosch|dinosaur|fossil|paläont|meteorit|exoplanet|asteroid|stern|galaxie|mathemati|vulkan|naturforsch|giftpflanze|baumart|genetik|meteorolog|wetter/i],
  ['geo', /^(insel|berg|see|fluss|gebirge|wüste|höhle|gletscher|bucht|meerenge|wasserfall|nationalpark|halbinsel|tal|pass|kap|moor|atoll|schlucht|landschaft)\b|inselgruppe|geographie|geografie|grenze|exklave|flusssystem|gewässer|naturschutzgebiet|unesco-welterbe/i],
  ['gesch', /archäolog|geschichte|historisch|antike|römisch|mittelalter|altertum|ägypt|schlacht|krieg|konflikt|kaiserreich|ausgrabung|steinzeit|bronzezeit|eisenzeit|^ereignis|handschrift|numismatik|münze|burg |schiffbruch|expedition/i],
];

export function topicOfCategories(categories) {
  if (categories.some((name) => UNWANTED.test(name))) return null;
  let best = null;
  for (const [topic, rule] of CATEGORY_RULES) {
    const hits = categories.filter((name) => rule.test(name)).length;
    if (hits > (best?.hits ?? 0)) best = { topic, hits };
  }
  return best?.topic ?? null;
}
