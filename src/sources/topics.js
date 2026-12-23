// Zuordnung der Zwischenüberschriften auf „Wikipedia:Exzellente Artikel“ und
// „Wikipedia:Lesenswerte Artikel“. Was hier fehlt, kommt nicht in den Feed, etwa
// einzelne Ortsteile, Bahnstrecken oder die vielen Listen von Nationalmannschaften.
const HEADINGS = {
  natur: [
    'Persönlichkeiten der Naturwissenschaften', 'Wissenschaftler', 'Wissenschaftsgeschichte', 'Biochemie', 'Chemie',
    'Physik', 'Geowissenschaften und Mineralogie', 'Geologie und Mineralogie', 'Genetik und Molekularbiologie',
    'Genetik, Populationsgenetik', 'Biologische Grundbegriffe', 'Grundbegriffe der Biologie',
    'Entwicklungsbiologie und Evolutionsbiologie', 'Allgemeine Ökologie, Landschaftsökologie', 'Systematik',
  ],
  weltraum: ['Astronomie', 'Raumfahrt'],
  tiere: [
    'Verhaltensbiologie', 'Pilze', 'Pflanzen', 'Spinnentiere', 'Insekten', 'Krebstiere', 'Weitere wirbellose Tiere',
    'Sonstige Wirbellose Tiere', 'Säugetiere', 'Vögel', 'Knorpel- und Knochenfische', 'Fische', 'Amphibien', 'Reptilien',
  ],
  urzeit: ['Paläontologie'],
  medizin: [
    'Anatomie und Physiologie', 'Viren, Bakterien, Einzeller', 'Medizin und Mikrobiologie', 'Medizin', 'Zahnmedizin',
    'Tiermedizin', 'Pharmazie', 'Gesundheitswesen', 'Persönlichkeiten der Medizin',
  ],
  mathe: ['Mathematik', 'Persönlichkeiten der Mathematik'],
  wetter: ['Klimatologie', 'Meteorologie'],
  tech: [
    'Bahn', 'Schifffahrt', 'Schiffsklassen', 'Schiffe', 'Luftfahrt', 'Mess- und Energietechnik', 'Fotografie',
    'Werkstoffe', 'Maschinenbau', 'Elektrotechnik', 'Verfahrenstechnik', 'Fahrgeschäfte',
    'Ingenieure, Erfinder und Techniker', 'Bergbau', 'Wasserbau', 'Straßenbau', 'Energietechnik', 'Handwerk',
    'Methoden, Techniken und Verfahren', 'Werkstoffkunde', 'Metallurgie',
  ],
  it: ['Computer und Videospielkonsolen', 'Informations- und Kommunikationstechnik', 'Informatik'],
  geo: [
    'Gewässer', 'Landschaften und Natursehenswürdigkeiten', 'Staaten', 'Regionen', 'Inseln',
    'Städte (weltweit)', 'Kartographie', 'Forschungsreisende', 'Heraldik und Vexillologie',
  ],
  gesch: [
    'Geschichte einzelner Regionen', 'Antike', 'Mittelalter', 'Frühe Neuzeit', '18. Jahrhundert', '19. Jahrhundert',
    '1900–1933', '1933–1945', '1945 bis heute', 'Imperialismus und Deutsches Kaiserreich', 'Erster Weltkrieg',
    'Zwischenkriegszeit', 'Zeit des Nationalsozialismus', 'Zweiter Weltkrieg',
    'Geschichte einzelner Städte, Regionen und Staaten', 'Militärgeschichte', 'Frauenwahlrecht',
  ],
  arch: [
    'Ur- und Frühgeschichte, Ägyptologie und Altorientalistik', 'Frühzeit außerhalb Europas und Vorderasiens',
    'Frühzeit Asiens außerhalb Vorderasiens', 'Frühzeit Amerikas', 'Historische Orte und Gebäude',
  ],
  mythen: [
    'Christentum', 'Christliche Persönlichkeiten', 'Persönlichkeiten des Christentums', 'Bibel', 'Judentum', 'Islam',
    'Religionen ostasiatischen Ursprungs', 'Religionsübergreifend', 'Weitere Religionen', 'Esoterik', 'Ritual',
  ],
  sprache: ['Sprache und Schrift', 'Onomastik'],
  psycho: ['Psychologie', 'Psychiatrie', 'Emotionen', 'Pädagogik'],
  philo: ['Philosophie', 'Persönlichkeiten der Philosophie', 'Geisteswissenschaften'],
  wirtschaft: [
    'Politik', 'Recht', 'Wirtschaft', 'Unternehmen', 'Wirtschaftswissenschaft', 'Dinge des Alltags', 'Massenmedien',
    'Zeitungen und Zeitschriften', 'Volkskunde und Brauchtum', 'Brauchtum', 'Subkulturen', 'Soziologie', 'Ethnologie',
    'Ethnologen', 'Persönlichkeiten der Sozial- und Wirtschaftswissenschaften', 'Philatelie',
  ],
  kunst: [
    'Bildende Kunst/Allgemeines', 'Bildende Kunst/Künstler', 'Bildende Kunst/Werke', 'Bildende Kunst', 'Körperkunst',
  ],
  bau: [
    'Architektur/Allgemeines', 'Architektur/Personen', 'Architektur', 'Burgen, Festungen und Schlösser',
    'Burgen und Schlösser', 'Einzelne Sakralbauten', 'Sakralbauten', 'Brücken, Tunnel und Türme', 'Brücken', 'Türme',
    'Sonstige Einzelbauten', 'Sonstige Bauwerke', 'Friedhöfe', 'Parks', 'Parks, Gärten und Friedhöfe',
  ],
  musik: [
    'Musik/Allgemeines', 'Musik/Künstler', 'Musik/Werke', 'Musik', 'Musikinstrumente', 'Persönlichkeiten der Musik',
  ],
  film: ['Radio, Film und Fernsehen', 'Fernsehen', 'Film', 'Persönlichkeiten aus Film und Fernsehen'],
  lit: [
    'Literatur und Theater/Autoren', 'Literatur und Theater/Werke u. a.', 'Literatur', 'Persönlichkeiten der Literatur',
    'Comic', 'Tanz und Theater', 'Aufführungshäuser für Tanz, Theater und Musik',
  ],
  spiele: ['Spiele'],
  essen: ['Essen, Trinken und Genießen'],
  sport: [
    'Olympische Spiele', 'Fußball', 'Motorsport', 'Tennis', 'Wintersport', 'Andere Sportartikel', 'Sportarten',
    'American Football', 'Basketball', 'Eishockey', 'Sportler',
  ],
  auto: ['Kraftfahrzeuge', 'Kraftfahrzeugtechnik', 'Automobile und Großfahrzeuge', 'Motorräder', 'Sonderfahrzeuge'],
};

const byHeading = new Map(Object.entries(HEADINGS).flatMap(([topic, names]) => names.map((name) => [name, topic])));

export const topicOfHeading = (heading) => byHeading.get(heading) ?? null;

// Themen, die in einem Feed zum Zeitvertreib nichts verloren haben.
const UNWANTED = /pornog|sexual|sexspielzeug|erotik|vergewaltig|mord(?!red)|mörder|suizid/i;

export const isUnwanted = (categories) => categories.some((name) => UNWANTED.test(name));

// Hier kommen auch Artikel hinein, die niemand ausgezeichnet hat, daher wird genauer geprüft.
export const FILTERED_TOPICS = ['raetsel', 'irrtum', 'rekorde', 'erfindung'];

// Die Beiträge aus „Schon gewusst?“ haben kein Thema, wohl aber ihre Artikel
// Kategorien. Es gewinnt das Thema mit den meisten Treffern, bei Gleichstand das
// weiter oben stehende. Ohne Treffer wird der Beitrag verworfen.
const CATEGORY_RULES = [
  ['raetsel', /nichtentziffert|geisterschiff|kryptid|ungeklärt/i],
  ['irrtum', /moderne sage|falschmeldung|wissenschaftlicher witz|wissenschaftliche fälschung|fälscher|überholte theorie|hochstapler|scherz/i],
  ['rekorde', /rekord/i],
  ['auto', /automobil|kraftfahrzeug|pkw|motorrad|kraftwagen|omnibus|kleinwagen|sportwagenmodell/i],
  ['sport', /(?<!tran)sport|fußball|olympi|turnier|rennfahrer|rennstrecke|leichtathlet|boxer|radrenn|schwimmer \(|turner \(/i],
  ['film', /film|fernseh|schauspiel|hörfunk|sitcom/i],
  ['musik', /album|(?<!g)lied\b|sänger|musik|\bband\b|rockband|popband|(?<!tr)oper\b|komponist|orgel|orchester|pianist|instrument \(/i],
  ['spiele', /computerspiel|brettspiel|kartenspiel|spielkonsole|^spiel|spielzeug|schach/i],
  ['it', /informatik|software|programmier|betriebssystem|computer|internet|algorithm|kryptolog|datenbank|netzwerkprotokoll|dateiformat|künstliche intelligenz/i],
  ['weltraum', /astronom|raumfahrt|raumsonde|satellit|weltraum|exoplanet|asteroid|\bstern\b|sternbild|galaxie|meteorit|teleskop|planet/i],
  ['urzeit', /dinosaur|fossil|paläont|ausgestorbene/i],
  ['wetter', /meteorolog|wetter|klima|wolke|\bwind\b|sturm/i],
  ['mathe', /mathemati|geometrie|zahlentheorie|\blogik/i],
  ['tiere', /botanik|zoolog|vögel|vogel|käfer|falter|insekt|spinne|säugetier|fische|pilz|pflanze|gewächse|echsen|schlangen|frosch|baumart|endemisch|libelle|fledermäuse|rüsseltiere|katzen|raubtiere|haustier|huftiere|mykologie|hunderasse|tierart|individuelle(s|r) (tier|baum)/i],
  ['medizin', /medizin|krankheit|arzneimittel|anatomie|chirurg|\barzt|virus|bakteri|hygiene|arzneistoff|hormon|organsystem|zelltyp/i],
  ['essen', /speise|gericht\b.*küche|küche|getränk|gebäck|wurst|käse|\bbier|\bwein|lebensmittel|backware|süßware|gemüse|kochen|koch \(|restaurant|kaffee/i],
  ['arch', /archäolog|ausgrabung|steinzeit|bronzezeit|eisenzeit|ägyptolog/i],
  ['mythen', /mytholog|gottheit|fabelwesen|sagengestalt|sage\b|religion|kloster|heilige|bibel|bischof|papst|christentum|christlich|judentum|islam|buddhis|hinduis|theolog/i],
  ['sprache', /sprache|redewendung|geflügeltes wort|linguist|sprachwissen|schriftsystem|namenkunde|dialekt|wortschatz|etymolog/i],
  ['psycho', /psycholog|psychiat|optische täuschung/i],
  ['philo', /philosoph|gedankenexperiment|paradox/i],
  ['kunst', /gemälde|maler|bildhauer|skulptur|kunstwerk|bildende kunst|grafiker|museum|plastik|fotograf|denkmal/i],
  ['bau', /architekt|bauwerk|brücke|turm|\bburg |\bschloss |erbaut|kirchengebäude|hochhaus|tunnel|baudenkmal|kulturdenkmal/i],
  ['lit', /literatur|literarisch|roman\b|erzählung|schriftsteller|autor\b|dichtung|lyrik|comic|theater|drama/i],
  ['tech', /technik|flugzeug|luftschiff|maschine|erfind|ingenieur|kraftwerk|bergwerk|schiffs?typ|schiff \(|u-boot|seilbahn|messgerät|werkstoff|talsperre|bahnstrecke|lokomotive|schienenverkehr|hochgeschwindigkeitszug|energie/i],
  ['natur', /physik|chemi|biolog|geolog|mineral|vulkan|naturforsch|genetik|ökolog/i],
  ['geo', /^(insel|berg|see|fluss|gebirge|wüste|höhle|gletscher|bucht|meerenge|wasserfall|nationalpark|halbinsel|tal|pass|kap|moor|atoll|schlucht|landschaft)\b|inselgruppe|geographie|geografie|\bstaat in\b|grenze|exklave|flusssystem|gewässer|naturschutzgebiet|unesco-welterbe/i],
  ['wirtschaft', /wirtschaft|unternehme|marke\b|münze|währung|bank\b|zeitung|recht |politik|brauch|mode\b|kleidung|volkskunde|soziolog|gesellschaft/i],
  ['gesch', /geschichte|historisch|antike|römisch|mittelalter|altertum|schlacht|krieg|konflikt|kaiserreich|^ereignis|handschrift|numismatik|schiffbruch|expedition/i],
];

// „Namensgeber für einen Asteroiden“ sagt nichts über das Thema.
const MEANINGLESS = /namensgeber|^Wikipedia:/i;

export function topicOfCategories(all) {
  const categories = all.filter((name) => !MEANINGLESS.test(name));
  if (isUnwanted(categories)) return null;
  let best = null;
  for (const [topic, rule] of CATEGORY_RULES) {
    const hits = categories.filter((name) => rule.test(name)).length;
    if (hits > (best?.hits ?? 0)) best = { topic, hits };
  }
  if (best) return best.topic;
  return categories.some((name) => name === 'Mann' || name === 'Frau') ? 'personen' : null;
}

// Kategorien der Wikipedia, deren Artikel sich fast alle als Karte eignen.
export const CATEGORIES = [
  ['raetsel', ['Nichtentziffertes Schriftsystem', 'Geisterschiff', 'Kryptid', 'Ungelöstes Problem der Mathematik']],
  ['irrtum', ['Moderne Sage', 'Wissenschaftliche Fälschung', 'Wissenschaftlicher Witz']],
  ['rekorde', ['Rekord', 'Geographischer Rekord', 'Klimatischer Rekord', 'Technischer Rekord', 'Tierischer Rekord', 'Pflanzlicher Rekord', 'Menschlicher Rekord', 'Sprachlicher Rekord']],
  ['mythen', ['Fabelwesen', 'Griechische Gottheit', 'Germanische Gottheit']],
  ['sprache', ['Redewendung', 'Geflügeltes Wort']],
  ['psycho', ['Kognitive Verzerrung', 'Optische Täuschung', 'Allgemeine Psychologie', 'Sozialpsychologie']],
  ['philo', ['Paradoxon', 'Gedankenexperiment']],
  ['wetter', ['Wolke', 'Wind']],
];
