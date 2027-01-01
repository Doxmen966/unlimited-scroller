import { PUZZLE_KINDS, TOPICS, SOURCES } from './topics.js';
import { createZoom } from './zoom.js';

const AHEAD = 4;
const RETRY_MS = 15_000;
const HEART = 'M12 20.5C5 15.5 2.5 12 2.5 8.4A4.9 4.9 0 0 1 12 6.6a4.9 4.9 0 0 1 9.5 1.8c0 3.6-2.5 7.1-9.5 12.1z';

const $ = (selector, root = document) => root.querySelector(selector);
const feed = $('#feed');
const dialog = $('#taste');
const profileDialog = $('#profiles');

let profile = null; // { id, name }

const escape = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const number = (value, puzzle) => {
  const text = puzzle?.year ? String(value) : value.toLocaleString('de-DE');
  return puzzle?.unit ? `${text} ${puzzle.unit}` : text;
};

async function api(path, body) {
  const response = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(profile && { 'X-Profile': profile.id }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  if (response.ok) return response.json();
  const { error } = await response.json().catch(() => ({}));
  throw Object.assign(new Error(`${path}: ${error ?? `Status ${response.status}`}`), { status: response.status, reason: error });
}

const report = (error) => console.error(error);

/* ---------- Karten zeichnen ---------- */

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const link = (url, text) =>
  `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(text)}</a>`;

function dateHtml({ eventDate }) {
  if (!eventDate) return '';
  const [year, month, day] = eventDate.split('-').map(Number);
  const now = new Date();
  const isDay = (date) => date.getMonth() + 1 === month && date.getDate() === day;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const when = isDay(now) ? `Heute vor ${now.getFullYear() - year} Jahren`
    : isDay(tomorrow) ? `Morgen vor ${tomorrow.getFullYear() - year} Jahren`
      : `Vor rund ${now.getFullYear() - year} Jahren`;
  const date = new Date(2000, month - 1, day).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
  return `<p class="date"><b>${date} ${year}</b><span>${when}</span></p>`;
}

const publishedHtml = ({ published, video }) => (published
  ? `<p class="published">${video ? 'Video' : 'Meldung'} vom ${new Date(`${published}T12:00`).toLocaleDateString('de-DE', { dateStyle: 'long' })}</p>` : '');

const topicHtml = (card) => `<p class="topic">
  <span class="badge ${card.topic}">${icon(TOPICS[card.topic].icon)}${TOPICS[card.topic].name}</span>
  ${card.puzzle ? '<span class="kind">Rätsel</span>' : card.video ? '<span class="kind">Video</span>' : ''}</p>`;

function puzzleHtml({ kind, puzzle }) {
  if (kind === 'quiz') {
    return `<div class="options">${puzzle.options.map((option, index) =>
      `<button type="button" data-option="${index}">${escape(option)}</button>`).join('')}</div>`;
  }
  if (kind === 'guess') {
    return `<div class="value">${escape(number(puzzle.start, puzzle))}</div>
      <input type="range" aria-label="Deine Schätzung" min="${puzzle.min}" max="${puzzle.max}" step="${puzzle.step}" value="${puzzle.start}">
      <button type="button" class="solid" data-guess>Auflösen</button>`;
  }
  return `<div class="value">0</div><div class="bits">${[128, 64, 32, 16, 8, 4, 2, 1].map((bit) =>
    `<button type="button" data-bit="${bit}" aria-pressed="false"><b>0</b>${bit}</button>`).join('')}</div>`;
}

const PLAY = 'M8 5.5v13l11-6.5z';

// Bewusst ein normaler Link: Android reicht ihn an die YouTube-App weiter. Eine „intent:“-Adresse
// endet in Brave mit einer Fehlerseite, wenn dort YouTube-Links im Browser bleiben sollen.
const youtubeLink = ({ youtube }, attributes, content) =>
  `<a href="https://www.youtube.com/watch?v=${escape(youtube)}" target="_blank" rel="noopener noreferrer" ${attributes}>${content}</a>`;

function videoHtml({ image, video }) {
  const preview = image ? `<img src="${image}" alt="" decoding="async">` : '';
  if (video.youtube) {
    return `<div class="picture video">${preview}${youtubeLink(video, 'class="play" aria-label="In YouTube ansehen"', icon(PLAY))}</div>`;
  }
  const { seconds } = video;
  const length = seconds ? `<span class="length">${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}</span>` : '';
  return `<div class="picture video">${preview}<button type="button" class="play" aria-label="Video abspielen">${icon(PLAY)}</button>${length}</div>`;
}

function cardHtml(card) {
  const picture = card.video ? videoHtml(card) : card.image
    ? `<div class="picture${card.drawing ? ' whole' : ''}"><img src="${card.image}" alt="${card.puzzle ? 'Bild zum Rätsel' : ''}" decoding="async"><svg class="heart" viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART}"/></svg>
      <button type="button" class="enlarge" aria-label="Bild vergrößern">${icon('M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7')}</button></div>`
    : '';
  const source = card.sourceUrl ? `<p class="source">Quelle: ${link(card.sourceUrl, card.sourceName)}</p>` : '';
  const context = card.hasContext
    ? `<details class="context"><summary>Mehr dazu</summary><div aria-live="polite"></div></details>` : '';
  // Einzelne Artikel sind durch die Frage klar, bei mehreren gehört der Name dazu.
  const explanation = card.explanation.map(({ title, url, text }) => `<p class="text">${
    card.explanation.length > 1 ? `<b>${escape(title)}:</b> ` : ''}${escape(text)}</p>
    <p class="source">${link(url, `Wikipedia, „${title}“, CC BY-SA 4.0, gekürzt`)}</p>`).join('');
  const { video } = card;
  const youtube = video?.youtube ? youtubeLink(video, 'class="solid"', 'In YouTube ansehen') : '';
  const article = SOURCES[card.source]?.form === 'news'
    ? `<a class="solid" href="${escape(card.sourceUrl)}" target="_blank" rel="noopener noreferrer">Ganzen Artikel lesen</a>` : '';
  const textSource = video?.textUrl ? `<p class="source">Text: ${link(video.textUrl, video.textSource)}</p>` : '';
  const text = `<p class="text">${escape(card.text)}</p>${youtube}${article}${textSource}${explanation}${context}${source}`;
  const credit = card.credit && (card.image || video)
    ? `<p class="source credit">${video ? 'Video' : 'Bild'}: ${card.licenseUrl ? link(card.licenseUrl, card.credit) : escape(card.credit)}</p>`
    : '';
  const body = !card.puzzle
    ? text
    : `${puzzleHtml(card)}<div class="solution" aria-live="polite" hidden><p class="text"><b class="verdict"></b></p>${text}${credit}</div>`;
  return `${picture}<div class="content">
    ${topicHtml(card)}${dateHtml(card)}${publishedHtml(card)}
    <h2${card.title.length > 75 ? ' class="long"' : ''}>${escape(card.title)}</h2>
    ${body}${card.puzzle ? '' : credit}
    <div class="actions">
      <button type="button" data-action="like" aria-pressed="${card.opinion === 'like'}">${icon(HEART)}Gefällt mir</button>
      <button type="button" data-action="save" aria-pressed="${card.saved}">${icon('M6 3h12v18l-6-4.5L6 21z')}Merken</button>
      <button type="button" data-action="less" aria-pressed="${card.opinion === 'less'}">${icon('M5 12h14')}Weniger</button>
      <button type="button" data-action="report" aria-label="Fehler melden" title="Fehler melden">${icon('M12 9v5M12 17v.01M12 3l9.5 17h-19z')}</button>
    </div>
  </div>`;
}

const REST_HTML = `<div class="content"><h2>Kurz aufschauen?</h2><p class="text stats"></p>
  <p class="text">Streck dich, schau aus dem Fenster, hol dir was zu trinken. Oder wisch einfach weiter.</p>
  <button type="button" class="solid" data-next>Weiter</button></div>`;
const EMPTY_HTML = `<div class="content"><h2>Nachschub ist unterwegs</h2>
  <p class="text">Der Server holt gerade neue Karten. Sie erscheinen hier von selbst.</p></div>`;
const BROKEN_HTML = `<div class="content"><h2>Bild nicht geladen</h2>
  <p class="text">Ohne Bild lässt sich dieses Rätsel nicht lösen.</p>
  <button type="button" class="solid" data-next>Weiter</button></div>`;
const OFFLINE_HTML = `<div class="content"><h2>Keine Verbindung zum Server</h2>
  <p class="text">Prüfe, ob du im Heimnetz oder über Tailscale verbunden bist. Die App versucht es von selbst weiter.</p></div>`;

function createElement(item) {
  const element = document.createElement('section');
  const { card } = item;
  if (card) {
    element.className = `card ${card.puzzle ? 'puzzle' : card.topic}${card.image || card.video ? '' : ' no-picture'}`;
    element.innerHTML = cardHtml(card);
    const image = $('.picture img', element);
    image?.addEventListener('load', () => {
      const ratio = image.naturalWidth / image.naturalHeight;
      image.parentElement.classList.toggle('whole', !card.video && (card.drawing || ratio < 0.6 || ratio > 2.4));
    });
    image?.addEventListener('error', () => {
      if (card.puzzle) return replaceBroken(item);
      if (card.video) return image.remove();
      image.parentElement.remove();
      $('.credit', element)?.remove();
      element.classList.add('no-picture');
    });
  } else {
    element.className = 'card notice no-picture';
    element.innerHTML = { rest: REST_HTML, empty: EMPTY_HTML, offline: OFFLINE_HTML }[item.notice];
  }
  item.element = element;
  return element;
}

// Ohne sein Bild ist ein Bilderrätsel nicht lösbar.
function replaceBroken(item) {
  const index = items.indexOf(item);
  if (index > current) {
    items.splice(index, 1);
    item.element.remove();
    return;
  }
  item.element.className = 'card notice no-picture';
  item.element.innerHTML = BROKEN_HTML;
}

/* ---------- Nachschub ---------- */

const items = [];
const started = Date.now();
let current = 0;
let restEvery = 8;
let generation = 0;
let loading = false;
let retryTimer;

function append(item) {
  items.push(item);
  feed.append(createElement(item));
}

function removeLast() {
  items.pop().element.remove();
}

const isWaiting = (item) => item?.notice === 'empty' || item?.notice === 'offline';

function restIsDue() {
  if (!restEvery) return false;
  const lastRest = items.findLastIndex((item) => item.notice === 'rest');
  return items.slice(lastRest + 1).filter((item) => item.card).length >= restEvery;
}

async function fill() {
  if (loading || items.length > current + AHEAD) return;
  loading = true;
  clearTimeout(retryTimer);
  const startedWith = generation;
  let notice;
  try {
    const cards = items.filter((item) => item.card);
    const query = new URLSearchParams({
      count: AHEAD + 1,
      position: cards.length,
      last: cards.at(-1)?.card.topic ?? '',
      exclude: cards.filter((item) => !item.seen).map((item) => item.card.id).join(','),
    });
    const result = await api(`/api/feed?${query}`);
    if (startedWith === generation) {
      if (result.cards.length && isWaiting(items.at(-1))) removeLast();
      for (const card of result.cards) {
        if (restIsDue()) append({ notice: 'rest' });
        append({ card });
      }
      if (!result.cards.length) notice = 'empty';
    }
  } catch (error) {
    report(error);
    notice = 'offline';
  } finally {
    loading = false;
  }
  if (startedWith !== generation) return fill();
  if (notice) {
    if (isWaiting(items.at(-1))) removeLast();
    append({ notice });
    retryTimer = setTimeout(fill, RETRY_MS);
  }
  current = Math.min(current, items.length - 1);
  markSeen();
}

// Nach einer Bewertung die noch nicht gesehenen Karten neu auswählen.
function reroll() {
  generation++;
  while (items.length > current + 1) removeLast();
  fill();
}

// Angezeigte Karten, von denen der Server noch nichts weiß.
const unsent = new Set();

/** Meldet die aktuelle Karte als gesehen und holt nach, was vorher nicht ankam. */
function markSeen() {
  const item = items[current];
  if (item?.card && !item.shown) {
    item.shown = true;
    unsent.add(item);
  }
  for (const waiting of unsent) sendSeen(waiting);
}

async function sendSeen(item) {
  unsent.delete(item);
  try {
    await api(`/api/cards/${item.card.id}`, { seen: true });
    item.seen = true;
  } catch (error) {
    // Lehnt der Server die Karte ab, etwa weil es sie nicht mehr gibt, hilft kein neuer Versuch.
    if (!(error.status < 500)) unsent.add(item);
    report(error);
  }
}

/* ---------- Bedienung ---------- */

function scrollToItem(index) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  items[index]?.element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
}

function onScroll() {
  const middle = feed.scrollTop + feed.clientHeight / 2;
  const index = items.findLastIndex((item) => item.element.offsetTop <= middle);
  if (index < 0 || index === current) return;
  current = index;
  for (const video of feed.querySelectorAll('video')) {
    if (!items[current].element.contains(video)) video.pause();
  }
  markSeen();
  fill();
  const stats = $('.stats', items[current].element);
  if (stats && !stats.textContent) {
    const minutes = Math.max(1, Math.round((Date.now() - started) / 60_000));
    const count = items.slice(0, current).filter((item) => item.card).length;
    stats.textContent = `Du hast ${count} Karten in ${minutes === 1 ? 'etwa einer Minute' : `${minutes} Minuten`} gesehen.`;
  }
}

function showState({ element, card }) {
  const pressed = { like: card.opinion === 'like', less: card.opinion === 'less', save: card.saved };
  for (const [action, value] of Object.entries(pressed)) {
    $(`[data-action=${action}]`, element).setAttribute('aria-pressed', value);
  }
}

async function change(item, changes) {
  const { card } = item;
  const before = { opinion: card.opinion, saved: card.saved };
  Object.assign(card, changes);
  showState(item);
  try {
    await api(`/api/cards/${card.id}`, changes);
    if ('opinion' in changes) reroll();
  } catch (error) {
    Object.assign(card, before);
    showState(item);
    report(error);
  }
}

async function showContext(details, { card }) {
  if (!details.open || details.dataset.loaded) return;
  const target = $('div', details);
  target.innerHTML = '<p class="text">Wird geladen …</p>';
  try {
    const { title, url, paragraphs } = await api(`/api/cards/${card.id}/context`);
    target.innerHTML = paragraphs.length
      ? paragraphs.map((paragraph) => `<p class="text">${escape(paragraph)}</p>`).join('')
        + `<p class="source">Auszug aus ${link(url, `Wikipedia, „${title}“, CC BY-SA 4.0`)}</p>`
      : `<p class="text">Der Artikel enthält nicht mehr dazu. ${link(url, 'Trotzdem ansehen')}</p>`;
    details.dataset.loaded = 'true';
  } catch (error) {
    report(error);
    target.innerHTML = '<p class="text">Gerade nicht erreichbar. Klappe es gleich noch einmal auf.</p>';
  }
}

async function reportCard(item, reported) {
  await api(`/api/cards/${item.card.id}`, { reported });
  let hint = item.element.querySelector('.reported');
  if (!hint) {
    hint = document.createElement('div');
    hint.className = 'content reported';
    hint.innerHTML = `<h2>Karte ausgeblendet</h2><p class="text">Sie kommt nicht wieder. Danke fürs Aufpassen!</p>
      <button type="button" class="solid" data-undo>Rückgängig</button>`;
    item.element.append(hint);
  }
  for (const child of item.element.children) child.hidden = (child === hint) !== reported;
  item.element.classList.toggle('no-picture', reported || !$('.picture', item.element));
}

function solve(element, verdict) {
  $('.verdict', element).textContent = verdict;
  $('.solution', element).hidden = false;
  element.classList.add('solved');
  // Liegt noch keine Erklärung bereit, wird der Hintergrund gleich geladen.
  const context = $('.context', element);
  if (context && !itemOf(element).card.explanation.length) context.open = true;
}

function chooseOption(element, puzzle, chosen) {
  const correct = Number(chosen.dataset.option) === puzzle.answer;
  for (const button of element.querySelectorAll('[data-option]')) {
    button.disabled = true;
    if (Number(button.dataset.option) === puzzle.answer) button.classList.add('right');
    else if (button === chosen) button.classList.add('wrong');
    else button.hidden = true;
  }
  solve(element, correct ? 'Richtig!' : 'Leider falsch.');
}

function submitGuess(element, puzzle, button) {
  const input = $('input', element);
  const difference = Math.abs(Number(input.value) - puzzle.answer);
  input.disabled = true;
  button.remove();
  const close = difference <= (puzzle.max - puzzle.min) * 0.03;
  const distance = puzzle.year ? `${difference} ${difference === 1 ? 'Jahr' : 'Jahre'}` : number(difference, puzzle);
  solve(element, difference === 0 ? 'Genau getroffen!' : `Du liegst ${distance} daneben.${close ? ' Stark geschätzt!' : ''}`);
}

function toggleBit(element, puzzle, button) {
  const on = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', on);
  $('b', button).textContent = on ? 1 : 0;
  const sum = [...element.querySelectorAll('[data-bit][aria-pressed=true]')]
    .reduce((total, bit) => total + Number(bit.dataset.bit), 0);
  $('.value', element).textContent = sum;
  if (sum !== puzzle.answer) return;
  for (const bit of element.querySelectorAll('[data-bit]')) bit.disabled = true;
  solve(element, 'Geschafft!');
}

const itemOf = (target) => {
  const element = target.closest('.card');
  return element && items.find((item) => item.element === element);
};

const TAP_MS = 300;
const zoom = createZoom($('#zoom'));
let lastTap = { time: 0, picture: null, timer: 0 };

const enlarge = (picture, item) => {
  const image = $('img', picture);
  if (image.naturalWidth) zoom(image.src, image.alt || 'Bild zur Karte', item.card.drawing);
};

/** Einmal tippen vergrößert, zweimal schnell tippen heißt „Gefällt mir“. */
function onPictureTap(picture, item) {
  const now = Date.now();
  clearTimeout(lastTap.timer);
  if (picture !== lastTap.picture || now - lastTap.time > TAP_MS) {
    lastTap = { time: now, picture, timer: setTimeout(enlarge, TAP_MS, picture, item) };
    return;
  }
  lastTap = { time: 0, picture: null, timer: 0 };
  const heart = $('.heart', picture);
  heart.classList.remove('pop');
  heart.getBoundingClientRect(); // Startet die Animation neu.
  heart.classList.add('pop');
  if (item.card.opinion !== 'like') change(item, { opinion: 'like' });
}

/** Erst jetzt lädt der Browser etwas vom Server des Senders. */
function playVideo(picture, { files }) {
  const player = document.createElement('video');
  Object.assign(player, { controls: true, playsInline: true, autoplay: true });
  for (const { url, type } of files) {
    player.append(Object.assign(document.createElement('source'), { src: url, type }));
  }
  // Jede Fassung meldet ihren eigenen Fehler. Ist danach keine mehr übrig, geht es nicht.
  player.addEventListener('error', () => setTimeout(() => {
    if (player.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      picture.innerHTML = '<p>Das Video ist gerade nicht erreichbar.</p>';
    }
  }, 100), true);
  picture.replaceChildren(player);
  player.focus();
}

feed.addEventListener('scroll', onScroll, { passive: true });
feed.addEventListener('click', ({ target }) => {
  const item = itemOf(target);
  if (!item) return;
  const picture = target.closest('.picture');
  if (picture && item.card.video) {
    if (item.card.video.files && $('.play', picture)) playVideo(picture, item.card.video);
    return;
  }
  if (target.closest('.enlarge')) return enlarge(picture, item);
  if (picture) return onPictureTap(picture, item);
  const button = target.closest('button');
  if (!button) return;

  const { card, element } = item;
  const { action, option, bit } = button.dataset;
  if ('next' in button.dataset) scrollToItem(current + 1);
  else if ('undo' in button.dataset) reportCard(item, false).catch(report);
  else if ('guess' in button.dataset) submitGuess(element, card.puzzle, button);
  else if (option) chooseOption(element, card.puzzle, button);
  else if (bit) toggleBit(element, card.puzzle, button);
  else if (action === 'save') change(item, { saved: !card.saved });
  else if (action === 'report') reportCard(item, true).catch(report);
  else if (action) change(item, { opinion: card.opinion === action ? null : action });
});
// „toggle“ steigt nicht auf, daher in der Einfangphase.
feed.addEventListener('toggle', ({ target }) => {
  if (target.matches('.context')) showContext(target, itemOf(target));
}, true);
feed.addEventListener('input', ({ target }) => {
  if (target.type !== 'range') return;
  const { card, element } = itemOf(target);
  $('.value', element).textContent = number(Number(target.value), card.puzzle);
});
addEventListener('keydown', (event) => {
  if (dialog.open || profileDialog.open || $('#zoom').open || event.target.matches('input, select')) return;
  const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
  if (!step) return;
  if (event.target.closest?.('summary, dialog')) return;
  event.preventDefault();
  // Lange Karten erst zu Ende zeigen, dann weiterblättern.
  const { element } = items[current];
  const rest = step > 0 ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop;
  if (rest > 2) element.scrollBy({ top: step * element.clientHeight * 0.7, behavior: 'smooth' });
  else scrollToItem(current + step);
});

/* ---------- Dein Geschmack ---------- */

const percent = (share) => `${Math.round(share * 100)} Prozent`;

function groupHtml([group, topics], enabled, weights, open) {
  const total = enabled.reduce((sum, topic) => sum + weights[topic], 0);
  const on = topics.filter((topic) => enabled.includes(topic));
  // Die letzte Kategorie bleibt an, sonst wäre der Feed leer.
  const locked = on.length === enabled.length;
  const rows = topics.map((topic) => {
    const checked = on.includes(topic);
    const bar = checked ? `<i class="${topic}" role="img" aria-label="${percent(weights[topic] / total)}"></i>` : '<small>ausgeblendet</small>';
    return `<div class="bar"><label><input type="checkbox" data-topic="${topic}"${checked ? ' checked' : ''}${checked && enabled.length === 1 ? ' disabled' : ''}>${TOPICS[topic].name}</label><span>${bar}</span></div>`;
  });
  return `<details class="group" data-group="${group}"${open ? ' open' : ''}>
    <summary>${group}<small>${on.length} von ${topics.length} an</small></summary>
    <button type="button" data-all="${on.length < topics.length}"${on.length === topics.length && locked ? ' disabled' : ''}>${on.length < topics.length ? 'Alle einschalten' : 'Alle ausschalten'}</button>
    ${rows.join('')}</details>`;
}

async function showTaste() {
  const { weights, disabledTopics, disabledPuzzles, disabledSources, saved, recent, unseen, restEvery: rest } = await api('/api/taste');
  const enabled = Object.keys(TOPICS).filter((topic) => !disabledTopics.includes(topic));
  const max = Math.max(...enabled.map((topic) => weights[topic]));
  const open = [...document.querySelectorAll('#bars [open]')].map((details) => details.dataset.group);
  const groups = Object.entries(Object.groupBy(Object.keys(TOPICS), (topic) => TOPICS[topic].group));
  $('#bars').innerHTML = groups.map((entry) => groupHtml(entry, enabled, weights, open.includes(entry[0]))).join('');
  for (const topic of enabled) {
    $(`#bars .${topic}`).style.width = `${weights[topic] / max * 100}%`;
  }
  const choices = (name, all, disabled) => all.map(([key, entry]) =>
    `<label><input type="checkbox" data-${name}="${key}"${disabled.includes(key) ? '' : ' checked'}>${entry.name}</label>`).join('');
  $('#puzzles').innerHTML = choices('puzzle', Object.entries(PUZZLE_KINDS), disabledPuzzles);
  for (const form of ['news', 'clip', 'youtube']) {
    $(`#${form}`).innerHTML = choices('source', Object.entries(SOURCES).filter(([, source]) => source.form === form), disabledSources);
  }
  const videosOff = disabledSources.some((source) => SOURCES[source].form !== 'news');
  $('#all-videos').dataset.on = videosOff;
  $('#all-videos').textContent = videosOff ? 'Alle einschalten' : 'Alle ausschalten';
  const list = (cards) => `<ul>${cards.map(({ title, sourceUrl }) =>
    `<li>${sourceUrl ? link(sourceUrl, title) : escape(title)}</li>`).join('')}</ul>`;
  $('#saved').innerHTML = saved.length ? list(saved) : '<p>Noch nichts gemerkt.</p>';
  $('#recent').innerHTML = recent.length ? list(recent) : '<p>Noch nichts gesehen.</p>';
  $('#rest').value = rest;
  $('#stock').textContent = `Ungesehene Karten auf Vorrat: ${unseen.toLocaleString('de-DE')}`;
  $('#profile-name').textContent = profile.name;
  if (!dialog.open) dialog.showModal();
}

$('#open').addEventListener('click', () => showTaste().catch(report));
$('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', ({ target }) => {
  if (target === dialog) dialog.close();
});
const unchecked = (name) => [...document.querySelectorAll(`[data-${name}]:not(:checked)`)].map((box) => box.dataset[name]);

async function saveTopics(focus) {
  try {
    await api('/api/settings', { disabledTopics: unchecked('topic') });
    reroll();
  } catch (error) {
    report(error);
  }
  await showTaste().catch(report); // Zeigt nach einem Fehler wieder den gespeicherten Stand.
  $(focus)?.focus();
}

$('#bars').addEventListener('change', ({ target }) => saveTopics(`[data-topic=${target.dataset.topic}]`));
$('#bars').addEventListener('click', ({ target }) => {
  if (!('all' in target.dataset)) return;
  const group = target.closest('details');
  for (const box of group.querySelectorAll('[data-topic]')) box.checked = target.dataset.all === 'true';
  saveTopics(`[data-group="${group.dataset.group}"] button`);
});
$('#puzzles').addEventListener('change', async ({ target }) => {
  try {
    await api('/api/settings', { disabledPuzzles: unchecked('puzzle') });
    reroll();
  } catch (error) {
    target.checked = !target.checked;
    report(error);
  }
});
async function saveSources() {
  try {
    await api('/api/settings', { disabledSources: unchecked('source') });
    reroll();
  } catch (error) {
    report(error);
  }
  await showTaste().catch(report);
}
for (const id of ['#news', '#clip', '#youtube']) {
  $(id).addEventListener('change', async ({ target }) => {
    await saveSources();
    $(`[data-source=${target.dataset.source}]`).focus();
  });
}
$('#all-videos').addEventListener('click', ({ target }) => {
  for (const box of document.querySelectorAll('#clip input, #youtube input')) box.checked = target.dataset.on === 'true';
  saveSources();
});
$('#rest').addEventListener('change', async ({ target }) => {
  try {
    await api('/api/settings', { restEvery: Number(target.value) });
    restEvery = Number(target.value);
    reroll();
  } catch (error) {
    report(error);
  }
});
// Lässt sich nicht rückgängig machen, daher erst nach einem zweiten Tipp.
function confirmTwice(button, host, action) {
  const label = button.textContent;
  const calm = () => {
    delete button.dataset.sure;
    button.textContent = label;
  };
  button.addEventListener('click', () => {
    if (button.dataset.sure) return action().catch(report);
    button.dataset.sure = 'true';
    button.textContent = 'Wirklich? Noch einmal tippen';
  });
  host.addEventListener('close', calm);
}
for (const [id, path] of [['#restart', '/api/restart'], ['#reset-all', '/api/reset']]) {
  confirmTwice($(id), dialog, async () => {
    await api(path, {});
    location.reload();
  });
}
$('#reset').addEventListener('click', async () => {
  try {
    await api('/api/taste/reset', {});
    for (const item of items) {
      if (!item.card) continue;
      item.card.opinion = null;
      showState(item);
    }
    reroll();
    await showTaste();
  } catch (error) {
    report(error);
  }
});

/* ---------- Profile ---------- */

function useProfile(id) {
  localStorage.setItem('profile', id);
  location.reload();
}

function chooseProfile(profiles) {
  $('#profile-list').innerHTML = profiles.map(({ id, name }) =>
    `<button type="button" data-profile="${id}" aria-current="${id === profile?.id}">${escape(name)}</button>`).join('');
  $('#edit-profile').hidden = !profile;
  $('#edit-name').value = profile?.name ?? '';
  $('#delete-profile').hidden = profiles.length === 1;
  $('#profile-error').textContent = '';
  if (!profileDialog.open) profileDialog.showModal();
}

/** Fehler wie ein vergebener Name gehören in den Dialog. */
async function tryProfile(work) {
  try {
    await work();
  } catch (error) {
    $('#profile-error').textContent = error.reason ?? 'Der Server ist gerade nicht erreichbar.';
    if (!error.reason) report(error);
  }
}

$('#switch').addEventListener('click', async () => {
  try {
    const { profiles } = await api('/api/profiles');
    dialog.close();
    chooseProfile(profiles);
  } catch (error) {
    report(error);
  }
});
$('#profile-list').addEventListener('click', ({ target }) => {
  const { profile: id } = target.dataset;
  if (!id) return;
  if (Number(id) === profile?.id) profileDialog.close();
  else useProfile(id);
});
$('#add-profile').addEventListener('submit', (event) => {
  event.preventDefault();
  tryProfile(async () => useProfile((await api('/api/profiles', { name: $('#new-name').value })).id));
});
$('#edit-profile form').addEventListener('submit', (event) => {
  event.preventDefault();
  tryProfile(async () => {
    await api(`/api/profiles/${profile.id}`, { name: $('#edit-name').value });
    location.reload();
  });
});
confirmTwice($('#delete-profile'), profileDialog, () => tryProfile(async () => {
  await api(`/api/profiles/${profile.id}/delete`, {});
  localStorage.removeItem('profile');
  location.reload();
}));
profileDialog.addEventListener('click', ({ target }) => {
  if (target === profileDialog && profile) profileDialog.close();
});
// Ohne Profil gibt es keinen Feed, also bleibt die Auswahl offen.
profileDialog.addEventListener('cancel', (event) => {
  if (!profile) event.preventDefault();
});
// Der Browser lässt sich davon nur einmal aufhalten.
profileDialog.addEventListener('close', () => {
  if (!profile) profileDialog.showModal();
});

async function start() {
  try {
    const { profiles } = await api('/api/profiles');
    const stored = Number(localStorage.getItem('profile'));
    profile = profiles.length === 1 ? profiles[0] : profiles.find(({ id }) => id === stored) ?? null;
    if (!profile) {
      $('#open').hidden = true;
      return chooseProfile(profiles);
    }
    localStorage.setItem('profile', profile.id);
    restEvery = (await api('/api/taste')).restEvery;
  } catch (error) {
    report(error);
    if (!items.length) append({ notice: 'offline' });
    setTimeout(start, RETRY_MS);
    return;
  }
  fill();
}
start();
