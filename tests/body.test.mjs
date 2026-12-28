import test from 'node:test';
import assert from 'node:assert/strict';
import { I, BED, centre, createWorld, lean, run, shove, standing, throwThing } from '../docs/body.js';

const man = (strength, seconds = 2) => run(createWorld({ strength }), seconds);
const after = (w, seconds) => { const falls = w.falls; run(w, seconds); return w.falls - falls; };
const directions = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
const fallsOutOf8 = (strength, push) => directions.reduce((n, [x, z]) => { const w = man(strength); shove(w, [x * push, 0, z * push]); return n + (after(w, 1.5) > 0); }, 0);

test('at full strength he walks for 10 seconds without falling', () => {
  const w = createWorld({ strength: 1 }), start = centre(w); let far = 0;
  run(w, 10, () => { assert.ok(standing(w)); far = Math.max(far, Math.hypot(centre(w)[0] - start[0], centre(w)[2] - start[2])); });
  assert.equal(w.falls, 0); assert.ok(far > 2, `only went ${far} m`);
});
test('the default strength lasts a minute and stays on the bed', () => {
  const w = createWorld({ strength: .8 });
  run(w, 60, () => assert.ok(Math.abs(centre(w)[0]) < BED.x && Math.abs(centre(w)[2]) < BED.z)); assert.equal(w.falls, 0);
});
test('at zero strength he folds within a second and never gets up', () => {
  const w = createWorld({ strength: 0 }); run(w, 1); assert.equal(w.state, 'down');
  run(w, 10); assert.equal(w.state, 'down'); assert.ok(centre(w)[1] < .35); assert.ok(Math.hypot(...w.v[0]) < .05, 'comes to rest');
});
test('less muscle means a lower, saggier walk', () => {
  const height = s => { let h = 0; run(man(s), 2, w => { h += w.x[I.pelvis][1] / 240; }); return h; };
  assert.ok(height(.3) < height(.5) && height(.5) < height(.9));
});
test('a small shove is absorbed from every side', () => { for (const s of [.5, .8, 1]) assert.equal(fallsOutOf8(s, 1.2), 0); });
test('a large shove always knocks him down', () => { for (const s of [.5, .8, 1]) assert.equal(fallsOutOf8(s, 6), 8); });
test('more muscle survives more shoves', () => {
  const total = s => [2.5, 3, 3.5, 4].reduce((n, p) => n + fallsOutOf8(s, p), 0); assert.ok(total(.4) > total(.7) && total(.7) > total(1), `${total(.4)} ${total(.7)} ${total(1)}`);
});
test('he gets up after a fall and walks on', () => {
  const w = man(.8); shove(w, [6, 0, 0]); run(w, 9); assert.ok(w.falls >= 1); assert.ok(standing(w));
});
test('he stays up on a gentle slope and loses a steep one', () => {
  const a = man(.8); a.tilt = [.2, 0]; assert.equal(after(a, 5), 0); const b = man(.8); b.tilt = [0, .5]; assert.ok(after(b, 5) > 0);
});
test('off the edge, he drops back onto the bed', () => {
  const w = man(.2); w.strength = 0; w.tilt = [.6, 0]; for (let i = 0; i < 18; i++) { w.x[i][0] += 6 - w.x[I.pelvis][0]; }
  let low = 0; run(w, 1.6, () => { low = Math.min(low, centre(w)[1]); }); w.tilt = [0, 0]; w.strength = .8; run(w, 9); assert.ok(low < -5); assert.ok(standing(w));
});
test('without footing, muscles cannot hold him in the air', () => {
  const w = createWorld({ strength: 1 }); for (const p of w.x) p[1] += 4; const h = centre(w)[1]; run(w, .5);
  assert.ok(Math.abs(h - centre(w)[1] - .5 * 9.81 * .25) < .12);
});
test('bones keep their length through a beating', () => {
  const w = man(.6); let worst = 0;
  run(w, 8, (w, i) => { if (i % 100 === 0) throwThing(w, i % 200 ? 'pillow' : 'clock', [w.x[0][0] - 3, 1.4, w.x[0][2]], [10, 1, 0]);
    for (const [a, b, lo, hi] of w.links) if (lo === hi) worst = Math.max(worst, Math.abs(Math.hypot(...w.x[a].map((v, k) => v - w.x[b][k])) - lo)); });
  assert.ok(worst < .06, `${worst} m`); assert.ok(w.x.flat().every(Number.isFinite)); assert.ok(lean(w) >= 0);
});
test('a held hand is carried and let go cleanly', () => {
  const w = man(.8); w.grab = { i: I.haL, to: [w.x[0][0] + .5, 1.7, w.x[0][2]] }; run(w, .6); assert.ok(w.x[I.haL][1] > 1.3);
  w.grab = null; run(w, 9); assert.ok(standing(w));
});
