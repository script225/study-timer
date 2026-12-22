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

// ---------- Ring color, as "#rrggbb"

const toRGB = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (rgb, other, amount) => rgb.map(v => v + (other - v) * amount);
const DARKEST = 0.78;   // the field stops short of pure black, which would vanish on a black screen

/** Color at a point of the field: hue from left to right, white at the top, dark at the bottom. x and y run 0 to 1. */
export function fieldColor(x, y) {
  const pure = [0, 4, 2].map(shift => 255 * Math.min(1, Math.max(0, Math.abs((x * 6 + shift) % 6 - 3) - 1)));
  return toHex(y < 0.5 ? mix(pure, 255, 1 - y * 2) : mix(pure, 0, (y * 2 - 1) * DARKEST));
}

/** Where a color sits on the field. Grays have no hue, so x is null. */
export function fieldSpot(hex) {
  const [r, g, b] = toRGB(hex), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, light = (hi + lo) / 510;
  const x = d < 12 ? null : (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6;
  return { x, y: light > 0.5 ? 1 - light : Math.min(1, 0.5 + (1 - light * 2) / DARKEST / 2) };
}

/** Marks, numbers and dot that stay readable on a ring of this color. */
export function ringInks(hex) {
  const rgb = toRGB(hex), [r, g, b] = rgb.map(v => (v / 255) ** 2.2), light = 0.21 * r + 0.72 * g + 0.07 * b, dark = light < 0.06;
  const marks = toHex(dark ? mix(rgb, 255, 0.75) : mix(rgb, 0, 0.5));
  return { marks, numbers: light < 0.26 ? '#ffffff' : toHex(mix(rgb, 0, 0.75)), pen: dark ? '#36363b' : marks };
}
