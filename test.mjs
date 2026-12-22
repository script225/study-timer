// node test.mjs
import assert from 'node:assert/strict';
import { Store, remaining, clock, duration, parsePlayer, ringShare, ringMinutes, fieldColor, fieldSpot, ringInks } from './core.js';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const at = (d, h = 14) => new Date(2026, 11, d, h).getTime();
const now = at(21), min = 60000, disk = memory();

const s = new Store(disk);
assert.equal(s.minutes, 25);
s.addSubject(' Math '); s.addSubject('math');
assert.deepEqual([s.subjects, s.subject], [['Math'], 'Math']);
s.start(now);
assert.equal(s.finishIfDue(now + 25 * min - 1000), false);
s.pause(now + 10 * min);
assert.equal(s.finishIfDue(now + 999 * min), false);
assert.equal(remaining(s.active, now + 999 * min), 15 * min);
s.resume(now + 20 * min);

const r = new Store(disk);                                   // reopened page
assert.deepEqual(r.active, s.active);
assert.equal(r.finishIfDue(now + 99 * min), true);
assert.equal(r.today(now), 25 * min);
r.start(now + 1); r.stop(now + 1 + 59000);
assert.equal(r.sessions.length, 1);                          // under a minute
r.start(now + 2); r.stop(now + 2 + 10 * min);
assert.equal(r.today(now), 35 * min);
r.start(now + 3); r.pause(now + 99 * min);
assert.equal(r.active, null);                                // pausing after the end finishes it
for (const d of [20, 19, 17]) { r.start(at(d)); r.finishIfDue(at(d) + 25 * min); }
assert.equal(r.streak(now), 3);
assert.equal(r.streak(at(22)), 3);
assert.equal(r.streak(at(23)), 0);
r.removeSubject('Math');
assert.deepEqual([r.subject, r.sessions[0].subject], [null, 'Math']);
const gone = r.sessions[0], count = r.sessions.length;
r.remove(gone.id); assert.equal(new Store(disk).sessions.length, count - 1);
r.restore(gone); assert.equal(r.history()[0].sessions.length, 3);

assert.deepEqual([1500000, 59000.0001, 0, 10800000].map(clock), ['25:00', '00:59', '00:00', '180:00']);
assert.deepEqual([80 * min, 60 * min, 5 * min].map(duration), ['1h 20m', '1h', '5m']);
const item = { uri: 'u', name: 'Song', artists: [{ name: 'A' }, { name: 'B' }], album: { images: [{ url: 'c' }] } };
assert.deepEqual(parsePlayer({ is_playing: true, item }), { id: 'u', title: 'Song', artist: 'A, B', cover: 'c' });
assert.equal(parsePlayer({ is_playing: false, item }), null);
assert.equal(parsePlayer(null), null);

// Ring: an hour a lap, longer sessions fill it once, and a drag can't jump over the top.
assert.deepEqual([ringShare(25 * min, 15 * min), ringShare(120 * min, 60 * min)], [0.25, 0.5]);
assert.deepEqual([ringMinutes(0.75, 25, true), ringMinutes(0, 25, true), ringMinutes(0.1, 90, false)], [45, 60, 6]);
assert.deepEqual([ringMinutes(0.02, 59, false), ringMinutes(0.98, 2, false), ringMinutes(0, 58, false), ringMinutes(0, 3, false)], [60, 1, 60, 1]);

// Color field: the corners are right, and a color is found again where it was picked.
assert.deepEqual([fieldColor(0, 0.5), fieldColor(1 / 3, 0.5), fieldColor(2 / 3, 0.5), fieldColor(0.4, 0)], ['#ff0000', '#00ff00', '#0000ff', '#ffffff']);
for (const [x, y] of [[0.1, 0.3], [0.55, 0.5], [0.8, 0.9]]) {
  const spot = fieldSpot(fieldColor(x, y));
  assert.ok(Math.abs(spot.x - x) < 0.01 && Math.abs(spot.y - y) < 0.01);
}
assert.equal(fieldSpot('#ffffff').x, null);
assert.deepEqual([ringInks('#36363b').numbers, ringInks('#ffd000').numbers], ['#ffffff', '#403400']);
console.log('all checks passed');
