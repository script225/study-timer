import { Store, remaining, clock, duration, day, ringShare, ringMinutes, fieldColor, fieldSpot, ringInks } from './core.js';
import { spotify } from './spotify.js';
import { drawGlass } from './vinyl.js';

const $ = id => document.getElementById(id);
const app = $('app'), store = new Store(localStorage);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const installed = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const pref = (key, value) => value === undefined ? localStorage.getItem(key) === 'true' : localStorage.setItem(key, value);
if (localStorage.getItem('sound') === null) pref('sound', true);

let song = null, full = false, hint = '', shown = null;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const icon = name => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
};

// ---------- Drawing the screen

const fullRecord = () => localStorage.getItem('face') !== 'lighthouse';
const hasVinyl = () => !!song || pref('always') || fullRecord();

/** For changes that move things around: the browser morphs the old layout into the new one. */
function morph(change) {
  if (!document.startViewTransition || document.hidden) return change();
  document.startViewTransition(change).finished.catch(() => {});
}

function render(animate = true) {
  const timer = store.active, state = !timer ? 'idle' : timer.end ? 'running' : 'paused';
  app.dataset.state = state;
  app.classList.toggle('full', full);
  app.classList.toggle('vinyl', hasVinyl());
  app.classList.toggle('spinning', !!song || pref('always'));
  app.classList.toggle('bigrecord', fullRecord());
  for (const face of $('faces').children) face.setAttribute('aria-pressed', (face.value === 'record') === fullRecord());

  const label = $('subject'), name = timer ? timer.subject ?? 'Study' : store.subject ?? 'Choose subject';
  label.firstElementChild.textContent = name;
  label.disabled = !!timer;
  label.classList.toggle('empty', !timer && !store.subject);

  const go = { idle: 'Start', running: 'Pause', paused: 'Resume' }[state], goLabel = $('go').firstElementChild;
  if (goLabel.textContent !== go) {
    goLabel.textContent = go;
    goLabel.animate({ opacity: [0, 1] }, 250);
  }
  $('end').setAttribute('aria-label', timer ? 'End' : 'History');
  for (const key of $('presets').children) key.setAttribute('aria-pressed', store.minutes == key.value);
  $('sound').setAttribute('aria-pressed', pref('sound'));
  $('sound').querySelector('use').setAttribute('href', pref('sound') ? '#i-sound' : '#i-mute');

  const streak = store.streak(), summary = `${duration(store.today())} today` + (streak ? `, ${streak}-day streak` : '');
  const news = state === 'paused' ? 'Paused' : hint || (store.last && !timer ? `${duration(store.last.ms)} logged` : '');
  $('note').textContent = news || summary;
  $('song').classList.toggle('on', !!song && !news);
  if (hasVinyl() && shown === null) showSong();
  tick(animate);
}

/** Runs every second while counting. Only touches what changed. */
function tick(animate = true) {
  const timer = store.active, total = timer?.total ?? store.minutes * 60000, left = timer ? remaining(timer, Date.now()) : total;
  const text = clock(left), time = $('time');
  if (time.textContent !== text) {
    setDigits(time, text, animate && !timer && time.textContent !== '' && !calm.matches);
    time.setAttribute('aria-label', timer ? `${text} remaining` : `${store.minutes} minutes. Change length`);
    app.style.setProperty('--wide', text.length > 5 ? 3.3 : 2.7);
  }
  turnRing(ringShare(total, left), total <= 3600000, animate);
}

const LAP = 2 * Math.PI * 164, arcs = document.querySelectorAll('.arc'), numbers = document.querySelectorAll('.numbers text');
let share = null, sliding;
/** Moves the ring's end. Small steps are instant; big ones ease there, and a new one takes over midway. */
function turnRing(target, showNumbers, animate) {
  cancelAnimationFrame(sliding);
  for (const n of numbers) n.style.opacity = showNumbers && Math.abs(n.textContent / 60 - target) > 0.05 ? 1 : 0;
  const draw = f => {
    share = f;
    for (const arc of arcs) arc.style.strokeDasharray = `${LAP * f} ${LAP * 2}`;
    const turn = f * 2 * Math.PI;
    $('knob').setAttribute('transform', `translate(${190 + 164 * Math.sin(turn)} ${190 - 164 * Math.cos(turn)}) rotate(${f * 360 + 90})`);
  };
  if (share === null || !animate || calm.matches || Math.abs(target - share) < 0.004) return draw(target);
  const from = share, start = performance.now();
  const step = now => {
    const t = Math.min(1, Math.max(0, now - start) / 600), eased = 1 - (1 - t) ** 4;
    draw(from + (target - from) * eased);
    if (t < 1) sliding = requestAnimationFrame(step);
  };
  sliding = requestAnimationFrame(step);
}

/** Drag the ring, or tap a spot on it, to set up to an hour. */
let dragging = false;
const face = $('face');
const setFromRing = (event, tapped) => {
  const box = face.getBoundingClientRect(), x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
  const away = Math.hypot(x, y) / box.width;
  if (tapped && (away < 0.32 || away > 0.53)) return false;
  const minutes = ringMinutes((Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1, store.minutes, tapped);
  if (minutes !== store.minutes) setMinutes(minutes, tapped);
  return true;
};
face.onpointerdown = event => {
  if (store.active || full || !setFromRing(event, true)) return;
  dragging = true;
  face.setPointerCapture(event.pointerId);
};
face.onpointermove = event => { if (dragging) setFromRing(event, false); };
face.onpointerup = face.onpointercancel = () => { dragging = false; };

function setDigits(box, text, roll) {
  const old = box.textContent.padStart(text.length);
  box.replaceChildren(...[...text].map((char, i) => {
    const span = el('span', { textContent: char, className: char === ':' ? 'colon' : '' });
    if (roll && old[i] !== char) {
      span.animate({ transform: ['translateY(.35em)', 'none'], opacity: [0, 1], filter: ['blur(4px)', 'none'] },
        { duration: 350, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    }
    return span;
  }));
}

// ---------- Timer

let ticker;
/** Lines ticks up with whole seconds of the countdown. */
function schedule() {
  clearTimeout(ticker);
  const timer = store.active;
  if (!timer?.end || document.hidden) return;
  ticker = setTimeout(() => {
    if (store.finishIfDue()) {
      chime();
      morph(() => render());
      update();
    } else {
      tick();
      schedule();
    }
  }, (remaining(timer, Date.now()) % 1000) + 5 || 1000);
}

function update() {
  schedule();
  stayAwake();
  listen();
}

$('go').onclick = () => {
  prepareSound();
  hint = '';
  !store.active ? store.start() : store.active.end ? store.pause() : store.resume();
  render();
  update();
};
$('end').onclick = () => {
  if (!store.active) return openHistory();
  store.stop();
  render();
  update();
};
for (const value of [15, 25, 45, 60]) {
  $('presets').append(el('button', { className: 'key', value, textContent: value, onclick: () => setMinutes(value) }));
}
const RING_COLORS = { pink: '#ff4d9d', red: '#f5262e', orange: '#ff6a00', yellow: '#ffd000', green: '#1fc157', blue: '#1f86ff', purple: '#8a3ffc', brown: '#9b5a2b', black: '#36363b', white: '#ffffff' };
function ringColor() {
  const saved = localStorage.getItem('ring');
  return /^#[0-9a-f]{6}$/.test(saved) ? saved : RING_COLORS[saved] ?? RING_COLORS.orange;   // earlier versions saved the name
}
function paintRing(spot) {
  const color = ringColor(), inks = ringInks(color), at = spot ?? fieldSpot(color);
  for (const [name, value] of Object.entries({ ring: color, ...inks })) document.documentElement.style.setProperty('--' + name, value);
  $('spot').style.left = `${(at.x ?? 0.5) * 100}%`;
  $('spot').style.top = `${at.y * 100}%`;
  for (const dot of $('colors').children) dot.setAttribute('aria-pressed', dot.value === color);
}
for (const [name, value] of Object.entries(RING_COLORS)) {
  const dot = el('button', { ariaLabel: name, value, onclick: () => { localStorage.setItem('ring', value); paintRing(); } });
  dot.style.setProperty('--swatch', value);
  $('colors').append(dot);
}
const field = $('field');
field.onpointerdown = field.onpointermove = event => {
  if (event.type === 'pointerdown') {
    field.setPointerCapture(event.pointerId);
    app.classList.add('picking');
  } else if (!app.classList.contains('picking')) return;
  const box = field.getBoundingClientRect(), within = v => Math.min(1, Math.max(0, v));
  const spot = { x: within((event.clientX - box.left) / box.width), y: within((event.clientY - box.top) / box.height) };
  localStorage.setItem('ring', fieldColor(spot.x, spot.y));
  paintRing(spot);
};
field.onpointerup = field.onpointercancel = () => app.classList.remove('picking');
paintRing();

function setMinutes(value, animate = true) {
  store.last = null;
  store.set('minutes', Math.min(180, Math.max(1, value)));
  render(animate);
}

// ---------- Sound and keeping the screen on

let audio;
/** iPhone only allows sound that was prepared during a tap. */
function prepareSound() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';   // plays over music instead of stopping it
    audio ??= new AudioContext();
    audio.resume();
  } catch { /* no sound on this browser */ }
}
async function chime() {
  if (!pref('sound') || !audio || document.hidden) return;
  await audio.resume();
  [659, 784, 1047, 784, 1047].forEach((pitch, i) => {
    const at = audio.currentTime + i * 0.24, tone = audio.createOscillator(), level = audio.createGain();
    tone.frequency.value = pitch;
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(0.3, at + 0.015);
    level.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
    tone.connect(level).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 1);
  });
}
$('sound').onclick = () => {
  pref('sound', !pref('sound'));
  prepareSound();
  chime();
  render();
};

let wake;
/** A web page can't alert from a locked phone, so keep it unlocked while counting. */
async function stayAwake() {
  const wanted = !!store.active?.end && !document.hidden;
  if (!wanted) { wake?.release(); wake = null; return; }
  if (wake && !wake.released) return;
  try { wake = await navigator.wakeLock?.request('screen'); } catch { return; }   // refused on low battery
  if (!store.active?.end) { wake?.release(); wake = null; }
}

// ---------- Full screen

const canFill = !!document.documentElement.requestFullscreen;   // never on iPhone, in any browser
$('maximize').onclick = event => {
  event.stopPropagation();
  if (!installed && !canFill && !pref('knowsInstall')) return $('install').showModal();
  if (canFill) document.documentElement.requestFullscreen().catch(() => {});
  hint = 'Tap to exit full screen';
  setFull(true);
  setTimeout(() => { hint = ''; if (full) render(); }, 4000);
};
$('anyway').onclick = event => {
  pref('knowsInstall', true);
  $('install').close();
  $('maximize').onclick(event);
};
app.onclick = () => { if (full) { document.exitFullscreen?.().catch(() => {}); setFull(false); } };
addEventListener('keydown', e => { if (e.key === 'Escape' && full) setFull(false); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && full) setFull(false); });
function setFull(on) {
  full = on;
  if (!on) hint = '';
  morph(() => render());
}

// ---------- The record

let polling, asking = false;
/** Checks Spotify every few seconds while the page is on screen. */
async function listen() {
  clearTimeout(polling);
  if (asking || !spotify.connected || document.hidden) return;
  asking = true;
  const found = await spotify.playing();
  asking = false;
  if (found !== undefined && found?.id !== song?.id) {
    song = spotify.connected ? found : null;
    showSong();
    render();
  }
  clearTimeout(polling);
  polling = setTimeout(listen, song ? 4000 : 6000);
}

/** Fades the next cover in under the glass. */
async function showSong() {
  const track = song, key = track?.id ?? '';
  shown = key;
  let cover = null;
  if (track?.cover) {
    try {
      cover = Object.assign(new Image(), { src: track.cover });
      await cover.decode();
    } catch { cover = null; }
    if (shown !== key) return;      // skipped ahead while loading
  }
  if (!hasVinyl()) return;          // the record shrinks away with its last cover still on
  const glass = el('canvas'), center = cover ?? el('div', { className: 'plain' }, icon('note'));
  const old = [...$('spin').children, ...$('center').children];
  drawGlass(glass, cover);
  $('spin').append(glass);
  $('center').append(center);
  const text = $('song');
  if (track) text.replaceChildren(el('div', { textContent: track.title }), el('small', { textContent: track.artist }));
  if (track) text.animate({ opacity: [0, 1] }, 600);
  const fades = old.length ? [glass, center].map(part => part.animate({ opacity: [0, 1] }, { duration: 600, easing: 'ease-in-out' }).finished) : [];
  await Promise.all(fades).catch(() => {});
  old.forEach(node => node.remove());
}

// ---------- Sheets

for (const sheet of document.querySelectorAll('dialog')) {
  const grab = el('div', { className: 'grab' }), close = el('button', { className: 'close', ariaLabel: 'Close', onclick: () => sheet.close() }, icon('x'));
  sheet.prepend(grab, close);
  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

  // Follows the finger, then carries on at the speed it was let go.
  let from = null, trail = [];
  const offset = y => { const d = y - from; return d > 0 ? d : -(-d * 60 * 0.55) / (60 + 0.55 * -d); };   // resists upward
  grab.onpointerdown = e => {
    from = e.clientY;
    trail = [[e.timeStamp, e.clientY]];
    grab.setPointerCapture(e.pointerId);
    sheet.style.transition = 'none';
  };
  grab.onpointermove = e => {
    if (from === null) return;
    trail = [...trail.slice(-4), [e.timeStamp, e.clientY]];
    sheet.style.transform = `translateY(${offset(e.clientY)}px)`;
  };
  grab.onpointerup = grab.onpointercancel = e => {
    if (from === null) return;
    const moved = offset(e.clientY), [[t0, y0]] = trail, speed = (e.clientY - y0) / Math.max(1, e.timeStamp - t0);   // px per ms
    from = null;
    const away = e.type === 'pointerup' && moved + speed * 200 > sheet.offsetHeight / 2;
    const rest = away ? sheet.offsetHeight - moved : moved;
    const time = away && speed > 0 ? Math.min(400, Math.max(140, rest / speed)) : 400;
    sheet.getBoundingClientRect();
    sheet.style.transition = '';
    sheet.style.transitionDuration = `${time}ms`;
    sheet.style.transform = '';
    if (away) sheet.close();
    setTimeout(() => { sheet.style.transitionDuration = ''; }, time);
  };
}

$('time').onclick = () => { if (!store.active && !full) { showLength(); $('length').showModal(); } };
function showLength() {
  $('range').value = store.minutes;
  $('lengthValue').textContent = `${store.minutes} min`;
}
const changeLength = value => { setMinutes(Number(value)); showLength(); };
$('range').oninput = e => changeLength(e.target.value);
$('less').onclick = () => changeLength(store.minutes - 1);
$('more').onclick = () => changeLength(store.minutes + 1);

$('subject').onclick = () => { showSubjects(); $('subjects').showModal(); document.activeElement?.blur(); };
function showSubjects() {
  const pick = name => () => { store.set('subject', name); render(); $('subjects').close(); };
  $('subjectList').replaceChildren(...[null, ...store.subjects].map(name => {
    const choose = el('button', { textContent: name ?? 'No subject', onclick: pick(name) });
    choose.setAttribute('aria-pressed', store.subject === name);
    const row = el('li', {}, choose);
    if (name) row.append(el('button', { className: 'mini', ariaLabel: `Remove ${name}`, onclick: () => { store.removeSubject(name); showSubjects(); render(); } }, icon('x')));
    return row;
  }));
}
$('addSubject').onsubmit = e => {
  e.preventDefault();
  store.addSubject(e.target.name.value);
  e.target.reset();
  render();
  $('subjects').close();
};

function openHistory() {
  const line = (label, value) => el('div', { className: 'row' }, el('span', { textContent: label }), el('span', { textContent: value }));
  const title = date => date === day(Date.now()) ? 'Today' : date === day(Date.now(), -1) ? 'Yesterday'
    : new Date(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const days = store.history(), streak = store.streak();
  $('days').replaceChildren(...(days.length ? [
    line('Streak', streak === 1 ? '1 day' : `${streak} days`), line('Last 7 days', duration(store.lastWeek())),
    ...days.flatMap(({ date, sessions, ms }) => [
      el('div', { className: 'dayhead' }, el('span', { textContent: title(date) }), el('span', { textContent: duration(ms) })),
      ...sessions.map(s => {
        const row = line(s.subject ?? 'Study', duration(s.ms));
        const button = el('button', { className: 'mini' }, icon('x'));
        button.ariaLabel = 'Remove session';
        button.onclick = () => {
          const removed = row.classList.toggle('removed');
          removed ? store.remove(s.id) : store.restore(s);
          button.classList.toggle('undo', removed);
          button.ariaLabel = removed ? 'Undo' : 'Remove session';
          button.replaceChildren(removed ? 'Undo' : icon('x'));
          render();
        };
        row.append(button);
        return row;
      }),
    ]),
  ] : [el('p', { className: 'dim', textContent: 'Finished sessions show up here.' })]));
  $('history').showModal();
}

for (const face of $('faces').children) face.onclick = () => { localStorage.setItem('face', face.value); if (!song) showSong(); render(); };
$('palette').onclick = event => { event.stopPropagation(); $('paletteSheet').showModal(); document.activeElement?.blur(); };   // not a tap to leave full screen
$('music').onclick = () => { showMusic(); $('musicSheet').showModal(); document.activeElement?.blur(); };
function showMusic(problem = '') {
  $('always').checked = pref('always');
  $('redirect').textContent = spotify.redirect;
  $('connect').elements.id.value = spotify.clientID;
  $('spotifyOn').hidden = !spotify.connected;
  $('login').hidden = spotify.connected || !spotify.ready;
  $('spotifyOff').hidden = spotify.connected || spotify.ready;
  $('problem').textContent = problem || spotify.problem;
}
$('always').onchange = e => { pref('always', e.target.checked); render(); };
$('login').onclick = () => spotify.connect();
$('connect').onsubmit = e => { e.preventDefault(); spotify.connect(e.target.elements.id.value); };
$('disconnect').onclick = () => { spotify.disconnect(); song = null; showSong(); showMusic(); render(); };

// ---------- Start up

document.addEventListener('touchstart', () => {}, { passive: true });   // makes :active work on iPhone
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && store.finishIfDue()) chime();
  render();
  update();
});
addEventListener('storage', () => location.reload());                   // changed in another tab

store.finishIfDue();
render();
update();
navigator.storage?.persist?.();
if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js');
spotify.finishConnecting().then(result => {
  if (!result) return;
  showMusic(result === 'connected' ? '' : result);
  $('musicSheet').showModal();
  listen();
});
