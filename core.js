// Timer, history and Spotify parsing. No page code in here, so test.mjs can check it.

/** A running timer stores when it ends, so it stays right while the phone is locked or the page is closed. */
export const remaining = (timer, now) =>
  timer.end == null ? timer.left : Math.min(timer.total, Math.max(0, timer.end - now));

export class Store {
  constructor(storage) {
    this.storage = storage;
    const load = (key, fallback) => {
      try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
    };
    this.sessions = load('sessions', []);
    this.active = load('active', null);
    this.subjects = load('subjects', []);
    this.subject = load('subject', null);
    this.minutes = load('minutes', 25);
    this.last = null;
  }

  set(key, value) {
    this[key] = value;
    this.storage.setItem(key, JSON.stringify(value));
  }

  start(now = Date.now()) {
    if (this.active) return;
    const total = this.minutes * 60000;
    this.last = null;
    this.set('active', { subject: this.subject, total, startedAt: now, end: now + total, left: total });
  }

  pause(now = Date.now()) {
    this.finishIfDue(now);
    if (this.active?.end) this.set('active', { ...this.active, left: remaining(this.active, now), end: null });
  }

  resume(now = Date.now()) {
    if (this.active && !this.active.end) this.set('active', { ...this.active, end: now + this.active.left });
  }

  /** Under a minute counts as a false start and isn't logged. */
  stop(now = Date.now()) {
    this.finishIfDue(now);
    if (!this.active) return;
    const timer = this.active, studied = timer.total - remaining(timer, now);
    this.set('active', null);
    if (studied >= 60000) this.log(timer, studied);
  }

  /** True when the timer has just run out. */
  finishIfDue(now = Date.now()) {
    const timer = this.active;
    if (!timer?.end || timer.end > now) return false;
    this.set('active', null);
    this.log(timer, timer.total);
    return true;
  }

  log(timer, ms) {
    // Counts toward the day it started, so running past midnight keeps that day's streak.
    this.last = { id: `${timer.startedAt}`, subject: timer.subject, ms, startedAt: timer.startedAt };
    this.set('sessions', [...this.sessions, this.last]);
  }

  remove(id) { this.set('sessions', this.sessions.filter(s => s.id !== id)); }
  restore(session) { this.set('sessions', [...this.sessions, session]); }

  addSubject(name) {
    name = name.trim();
    if (!name) return;
    const match = this.subjects.find(s => s.toLowerCase() === name.toLowerCase());
    if (!match) this.set('subjects', [...this.subjects, name]);
    this.set('subject', match ?? name);
  }

  /** Past sessions keep the label. */
  removeSubject(name) {
    this.set('subjects', this.subjects.filter(s => s !== name));
    if (this.subject === name) this.set('subject', null);
  }

  today(now = Date.now()) { return sum(this.sessions.filter(s => day(s.startedAt) === day(now))); }
  lastWeek(now = Date.now()) { return sum(this.sessions.filter(s => s.startedAt >= day(now, -6))); }

  /** Days in a row. Not having studied yet today doesn't break it. */
  streak(now = Date.now()) {
    const studied = new Set(this.sessions.map(s => day(s.startedAt)));
    let back = studied.has(day(now)) ? 0 : -1, count = 0;
    while (studied.has(day(now, back))) { count++; back--; }
    return count;
  }

  history() {
    const days = new Map();
    for (const s of [...this.sessions].sort((a, b) => b.startedAt - a.startedAt)) {
      const key = day(s.startedAt);
      days.set(key, [...(days.get(key) ?? []), s]);
    }
    return [...days].map(([date, sessions]) => ({ date, sessions, ms: sum(sessions) }));
  }
}

const sum = sessions => sessions.reduce((total, s) => total + s.ms, 0);

/** Local midnight, `offset` days away. Goes through the calendar, so clock changes don't break it. */
export function day(time, offset = 0) {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime();
}

export function clock(ms) {
  const s = Math.ceil(ms / 1000 - 0.05);   // tolerate tick jitter
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function duration(ms) {
  const m = Math.floor(ms / 60000);
  return m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
}

/** A song, or null when nothing is playing. */
export function parsePlayer(player) {
  if (!player?.is_playing || !player.item) return null;
  const { uri, name, artists = [], album } = player.item;
  return { id: uri, title: name, artist: artists.map(a => a.name).join(', '), cover: album?.images?.[0]?.url ?? null };
}

// ---------- Song colors

const toHSL = (r, g, b) => {
  const hi = Math.max(r, g, b) / 255, lo = Math.min(r, g, b) / 255, d = hi - lo, l = (hi + lo) / 2;
  if (!d) return [0, 0, l];
  const h = hi === r / 255 ? ((g - b) / 255 / d + 6) % 6 : hi === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
};

/**
 * The cover's strongest color as five shades for the ring: highlight, main, shadow, marks, numbers.
 * Averaging a cover gives mud, so this finds the most colorful hue instead.
 */
export function ringColors(pixels) {
  const bins = Array.from({ length: 18 }, () => ({ weight: 0, x: 0, y: 0, s: 0 }));
  for (let i = 0; i < pixels.length; i += 4) {
    const [h, s, l] = toHSL(pixels[i], pixels[i + 1], pixels[i + 2]);
    const chroma = s * (1 - Math.abs(2 * l - 1)), bin = bins[Math.floor(h / 20) % 18], turn = h * Math.PI / 180;
    bin.weight += chroma * chroma;
    bin.x += Math.cos(turn) * chroma * chroma;
    bin.y += Math.sin(turn) * chroma * chroma;
    bin.s += s * chroma * chroma;
  }
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a)), count = pixels.length / 4;
  const gray = best.weight / count < 0.003;     // black and white cover
  const h = Math.round((Math.atan2(best.y, best.x) * 180 / Math.PI + 360) % 360);
  const s = gray ? 0 : Math.round(Math.min(0.9, Math.max(0.6, best.s / best.weight)) * 100);
  // Blues and purples look darker than yellows at the same lightness.
  const l = gray ? 86 : h > 215 && h < 290 ? 68 : h > 45 && h < 190 ? 48 : 58;
  return [Math.min(94, l + 20), l, l - 9, l * 0.42, l * 0.27].map(v => `hsl(${h} ${s}% ${Math.round(v)}%)`);
}

// ---------- The ring: a full circle is an hour, unless the session is longer

export const ringShare = (total, left) => (total <= 3600000 ? left / 3600000 : left / total);

/** Minutes for a point on the ring. Dragging stops at the top instead of jumping between 1 and 60. */
export function ringMinutes(turn, was, tapped) {
  const m = Math.round(turn * 60) % 60;
  if (tapped || was > 60) return m || 60;
  if (m - was > 30) return 1;
  if (was - m > 30) return 60;
  return m || (was > 30 ? 60 : 1);
}
