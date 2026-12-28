// Active ragdoll. Pure maths, no drawing, no browser needed.
//
// There are two characters here. The "dream" is an animation: a walk made of
// target positions for 18 points. The "body" is 18 heavy points held together by
// bones, with gravity, friction and collisions. Muscles pull body towards dream,
// and the most they can pull is set by `strength` (0 to 1).
//
// Everything is measured in the bed's own frame, so the bed is always the plane
// y = 0. Tilting the bed turns gravity.

export const JOINTS = ['pelvis', 'chest', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR',
  'hipL', 'knL', 'anL', 'toL', 'hipR', 'knR', 'anR', 'toR', 'belly'];
export const I = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
const N = JOINTS.length;
//              pel ches head shL elL haL shR elR haR hipL knL anL toL hipR knR anR toR bel
const MASS =   [10, 9,  4,  3,  2,  1,  3,  2,  1,  4,  3,  2,  1,  4,  3,  2,  1,  6];
const RADIUS = [.15, .15, .17, .08, .06, .06, .08, .06, .06, .09, .075, .07, .055, .09, .075, .07, .055, .14];
const TOTAL = MASS.reduce((a, b) => a + b);
export const BONES = [['pelvis', 'chest', .17], ['chest', 'head', .13],
  ['shL', 'elL', .065], ['elL', 'haL', .06], ['shR', 'elR', .065], ['elR', 'haR', .06],
  ['hipL', 'knL', .085], ['knL', 'anL', .075], ['hipR', 'knR', .085], ['knR', 'anR', .075],
  ['anL', 'toL', .06], ['anR', 'toR', .06]].map(([a, b, r]) => [I[a], I[b], r]);

const THIGH = .37, SHIN = .37, UPARM = .25, FOREARM = .24, FOOT = .15;
const STAND = .8, G = 9.81, GRIP = .36;
export const BED = { x: 4.4, z: 3.3 };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = (a, d = [0, 1, 0]) => { const l = len(a); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : d; };
const mix = (a, b, t) => add(a, sub(b, a), t);

// Two-bone reach: where the knee or elbow goes, bending towards `pole`.
function bend(a, b, l1, l2, pole) {
  let d = sub(b, a); let L = len(d); const n = norm(d, [0, -1, 0]);
  L = clamp(L, Math.abs(l1 - l2) + .01, (l1 + l2) * .999);
  const along = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const side = norm(add(pole, n, -dot(pole, n)), [0, 0, 1]);
  return [add(add(a, n, along), side, out), add(a, n, L)];
}

// The animation. Returns 18 target points.
//   root: point on the bed under him   up, fwd: which way he stands and faces
//   vel: ground velocity the steps must match   phase: 0..1 through the walk cycle
//   low: 0 standing, 1 sitting with legs out
export function dreamPose({ root, up, fwd, vel, phase, low = 0, period = 1.05, t = 0 }) {
  const lat = norm(cross(up, fwd), [1, 0, 0]);
  const f = norm(cross(lat, up), [0, 0, 1]);
  const speed = Math.hypot(vel[0], vel[2]);
  const w = phase * Math.PI * 2;
  const h = STAND * (1 - low) + .17 * low - .018 * Math.cos(w * 2) * (1 - low);
  const out = new Array(N);
  const pelvis = add(add(root, up, h), lat, .03 * Math.sin(w) * (1 - low));
  const tUp = norm(add(add(up, f, .06 - .1 * low), lat, -.05 * Math.sin(w)));
  const twist = .07 * Math.sin(w);
  out[I.pelvis] = pelvis;
  const chest = out[I.chest] = add(pelvis, tUp, .44);
  out[I.belly] = add(add(pelvis, tUp, .2), f, .16);
  out[I.head] = add(add(add(chest, tUp, .31), f, .035 + .015 * Math.sin(w * 2)), lat, .05 * Math.sin(t * 1.3));
  for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
    const hip = out[I['hip' + S]] = add(pelvis, lat, .1 * s);
    let p = (phase + (s > 0 ? 0 : .5)) % 1, off, lift = 0;
    if (p < .6) off = .5 - p / .6;
    else { const q = (p - .6) / .4; off = -.5 + ease(0, 1, q); lift = Math.sin(Math.PI * q) * (.09 + .06 * Math.min(speed, 2)); }
    off *= .6 * period * (1 - low); lift *= 1 - low;
    let foot = add(add(root, lat, .115 * s), vel, off);
    foot = add(foot, f, .62 * low - .02);
    foot[1] = root[1] + .075 + lift;
    const [knee, ankle] = bend(hip, foot, THIGH, SHIN, add(f, up, .3 * low));
    out[I['kn' + S]] = knee; out[I['an' + S]] = ankle;
    out[I['to' + S]] = add(ankle, norm(add(add(f, up, low * 1.2), [0, 1, 0], lift * 2 - .1)), FOOT);
    // Arms straight out in front, as every cartoon sleepwalker holds them.
    const sh = out[I['sh' + S]] = add(add(chest, lat, .19 * s), f, -twist * s);
    const wave = .12 * Math.sin(w + (s > 0 ? 0 : Math.PI)) + .05 * Math.sin(t * 1.7 + s);
    const reach = norm(add(add(f, up, -.12 + wave - .3 * low), lat, .1 * s));
    const [el, ha] = bend(sh, add(sh, reach, .46), UPARM, FOREARM, add(up, lat, -.8 * s).map(v => -v));
    out[I['el' + S]] = el; out[I['ha' + S]] = ha;
  }
  return out;
}

export function createWorld(opts = {}) {
  const w = {
    strength: opts.strength ?? .8,
    tilt: [0, 0],           // radians: roll towards +x, pitch towards +z
    state: 'walk',          // walk | down | rise
    clock: 0, falls: 0, upright: 0, best: 0, stagger: 0, rise: 0, still: 0, rest: 0,
    x: [], v: [], dream: [], pull: new Float64Array(N), things: [], grab: null, hits: [],
    root: [opts.x ?? 1.9, 0, opts.z ?? 0], yaw: 0, vel: [0, 0, 0], phase: 0, contact: 1, authority: 1,
    path: opts.path ?? 'loop',
  };
  w.dream = dreamPose({ root: w.root, up: [0, 1, 0], fwd: [0, 0, 1], vel: [0, 0, 0], phase: 0 });
  w.x = w.dream.map(p => p.slice()); w.v = w.x.map(() => [0, 0, 0]);
  w.links = makeLinks(w.x);
  return w;
}

function makeLinks(x) {
  const L = [], d = (a, b) => len(sub(x[a], x[b]));
  const fix = (a, b, l) => L.push([I[a], I[b], l ?? d(I[a], I[b]), l ?? d(I[a], I[b])]);
  const range = (a, b, lo, hi) => L.push([I[a], I[b], lo, hi]);
  const torso = ['pelvis', 'chest', 'shL', 'shR', 'hipL', 'hipR', 'belly'];
  torso.forEach((a, i) => torso.slice(i + 1).forEach(b => fix(a, b)));
  fix('chest', 'head'); range('head', 'pelvis', .62, .78); range('head', 'shL', .26, .46); range('head', 'shR', .26, .46);
  range('head', 'belly', .45, .7);
  for (const S of 'LR') {
    fix('sh' + S, 'el' + S, UPARM); fix('el' + S, 'ha' + S, FOREARM); range('sh' + S, 'ha' + S, .16, .485);
    fix('hip' + S, 'kn' + S, THIGH); fix('kn' + S, 'an' + S, SHIN); range('hip' + S, 'an' + S, .24, .735);
    fix('an' + S, 'to' + S, FOOT); range('kn' + S, 'to' + S, .33, .47);
    range('ha' + S, 'belly', .2, 9); range('ha' + S, 'chest', .22, 9); range('ha' + S, 'head', .24, 9);
    range('kn' + S, 'chest', .3, 9); range('el' + S, 'belly', .2, 9);
  }
  range('knL', 'knR', .15, 9); range('anL', 'anR', .13, 9); range('haL', 'haR', .12, 9);
  return L;
}

export function gravityOf(w) {
  const [a, b] = w.tilt; const y = -Math.sqrt(Math.max(.2, 1 - Math.sin(a) ** 2 - Math.sin(b) ** 2));
  return [Math.sin(a) * G, y * G, Math.sin(b) * G];
}
export function centre(w) {
  let c = [0, 0, 0]; for (let i = 0; i < N; i++) c = add(c, w.x[i], MASS[i] / TOTAL); return c;
}
export const torsoUp = w => norm(sub(w.x[I.chest], w.x[I.pelvis]));
export function lean(w) { return Math.acos(clamp(dot(torsoUp(w), norm(gravityOf(w).map(v => -v))), -1, 1)); }
export const standing = w => w.state === 'walk' && lean(w) < .7 && w.x[I.pelvis][1] > .5;

// A shove: `push` is the change in his overall speed, in m/s, landing mostly at one joint.
export function shove(w, push, joint = I.chest) {
  const share = .55;
  for (let i = 0; i < N; i++) w.v[i] = add(w.v[i], push, 1 - share);
  const near = [joint, ...w.links.filter(l => l[2] === l[3] && (l[0] === joint || l[1] === joint)).map(l => l[0] === joint ? l[1] : l[0])];
  const m = near.reduce((a, i) => a + MASS[i], 0);
  for (const i of near) w.v[i] = add(w.v[i], push, share * TOTAL / m);
}

export function throwThing(w, kind, from, vel) {
  const spec = kind === 'clock' ? { r: .17, m: 50, bounce: .35 } : { r: .24, m: 6, bounce: .1 };
  const o = { kind, x: from.slice(), v: vel.slice(), age: 0, hit: false, ...spec };
  w.things.push(o); if (w.things.length > 9) w.things.shift();
  return o;
}

function respawn(w) {
  const c = centre(w), to = [0, 4.2, 0];
  for (let i = 0; i < N; i++) { w.x[i] = add(add(w.x[i], c, -1), to); w.v[i] = [0, -1, 0]; }
  w.grab = null; w.state = 'down'; w.rest = 0; w.still = 0;
}
function fall(w) {
  if (w.state === 'walk') { w.falls++; w.upright = 0; }
  w.state = 'down'; w.rest = 0; w.still = 0; w.rise = 0;
}

export function step(w, dt = 1 / 120) {
  w.clock += dt; w.hits.length = 0;
  const g = gravityOf(w), up = norm(g.map(v => -v)), S = clamp(w.strength, 0, 1);
  const c = centre(w); let cv = [0, 0, 0];
  for (let i = 0; i < N; i++) cv = add(cv, w.v[i], MASS[i] / TOTAL);
  const over = p => Math.abs(p[0]) < BED.x && Math.abs(p[2]) < BED.z;
  const feet = [I.anL, I.toL, I.anR, I.toR];
  const footDown = feet.some(i => over(w.x[i]) && w.x[i][1] < RADIUS[i] + .04);
  const bodyDown = w.x.some((p, i) => over(p) && p[1] < RADIUS[i] + .03);
  const touching = w.state === 'rise' ? bodyDown : footDown;
  w.contact += ((touching ? 1 : 0) - w.contact) * Math.min(1, dt * 14);
  const tu = torsoUp(w), tilt = lean(w);

  // --- what state is he in ---
  const under = add(c, up, -c[1] / Math.max(.3, up[1])); under[1] = 0;   // centre of mass dropped onto the bed
  const slip = Math.hypot(under[0] - w.root[0], under[2] - w.root[2]);
  w.stagger += (clamp(slip / .3 + tilt / .8, 0, 1.5) - w.stagger) * Math.min(1, dt * 8);
  if (w.state === 'walk') {
    w.upright += dt; w.best = Math.max(w.best, w.upright);
    if (tilt > 1.0 || w.x[I.pelvis][1] < .4 || slip > .17 + .24 * S) fall(w);
  } else if (w.state === 'down') {
    w.rest += dt; w.still = len(cv) < .6 ? w.still + dt : 0;
    if (w.rest > .9 && w.still > .35 && S > .3 && over(c) && !w.grab) {
      w.state = 'rise'; w.rise = 0;
      const dir = sub(mix(w.x[I.anL], w.x[I.anR], .5), w.x[I.chest]);   // sit up facing his own feet
      w.yaw = Math.atan2(dir[0], dir[2]);
      w.root = [w.x[I.pelvis][0], 0, w.x[I.pelvis][2]]; w.vel = [0, 0, 0];
    }
  } else {
    w.rise += dt / 1.9;
    if (w.rise >= 1) { if (tilt < .6 && w.x[I.pelvis][1] > .52) w.state = 'walk'; else fall(w); }
    else if (w.rise > .5 && tilt > 1.25) fall(w);
  }

  // --- the dream walks ---
  let fwd = [Math.sin(w.yaw), 0, Math.cos(w.yaw)];
  const authority = w.state === 'walk' ? w.contact * (1 - ease(.55, 1.05, tilt))
    : w.state === 'rise' ? w.contact * ease(0, .25, w.rise) : 0;
  w.authority = authority;
  let want = [0, 0, 0];
  if (w.state === 'walk') {
    if (w.path === 'loop') {       // stroll round an oval, steering back to it after a shove
      const ex = w.root[0] / 2.5, ez = w.root[2] / 1.55, r = Math.hypot(ex, ez) || 1;
      const goal = [-ez / r * 2.5 - ex * (r - 1) * 5, 0, ex / r * 1.55 - ez * (r - 1) * 5];
      let d = Math.atan2(goal[0], goal[2]) - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      w.yaw += clamp(d * 2.2, -1.5, 1.5) * dt;
    }
    fwd = [Math.sin(w.yaw), 0, Math.cos(w.yaw)];
    want = fwd.map(v => v * .8 * ease(.2, .6, S));
  }
  const lead = w.state === 'down' ? 14 : 5.5;     // the dream chases the body, so he steps the way he is pushed
  const gv = [want[0] + (under[0] - w.root[0]) * lead, 0, want[2] + (under[2] - w.root[2]) * lead];
  w.root = add(w.root, gv, dt); w.root[1] = 0;
  w.vel = mix(w.vel, gv, Math.min(1, dt * 9));
  const sp = Math.hypot(w.vel[0], w.vel[2]);
  const period = 1.05 / (1 + clamp(sp - .8, 0, 2) * .55);
  w.phase = (w.phase + dt / period) % 1;
  const low = w.state === 'rise' ? 1 - ease(.35, .95, w.rise) : 0;
  const bf = norm(sub(w.x[I.belly], mix(w.x[I.pelvis], w.x[I.chest], .45)), fwd);   // where his belly points
  const drawn = dreamPose({ root: w.root, up, fwd, vel: w.vel, phase: w.phase, low, period, t: w.clock });
  // Without footing, muscles may only bend joints, so the pose is built round his own torso.
  const pu = norm(mix(tu, up, authority)), pf = authority > .98 ? fwd : norm(mix(bf, fwd, authority), bf);
  const goal = authority > .98 ? drawn : dreamPose({ root: w.root, up: pu, fwd: pf, vel: w.vel, phase: w.phase, low, period, t: w.clock });
  if (authority <= .98) {          // feet follow the leaning torso too
    const free = 1 - authority;
    for (const s of [1, -1]) {
      const T = s > 0 ? 'L' : 'R', hip = goal[I['hip' + T]], lift = .1 * Math.sin((w.phase + (s > 0 ? 0 : .5)) * 6.283);
      const loose = add(add(hip, pu, -.7), pf, lift);
      const foot = mix(goal[I['an' + T]], loose, free);
      const [k, a] = bend(hip, foot, THIGH, SHIN, pf);
      goal[I['kn' + T]] = k; goal[I['an' + T]] = a; goal[I['to' + T]] = add(a, norm(add(pf, pu, -.2)), FOOT);
    }
  }

  // --- muscles ---
  const flop = w.state === 'down' ? .06 + .2 * S * S : 1;
  const M = S * flop, kp = 60 * M + 360 * M * M, kd = 2 * Math.sqrt(kp) * .62, cap = 15 * M + 75 * M * M;
  let gc = [0, 0, 0]; for (let i = 0; i < N; i++) gc = add(gc, goal[i], MASS[i] / TOTAL);
  const shift = sub(gc, c), acc = [], net = [0, 0, 0];
  const last = w.goal ?? goal;
  for (let i = 0; i < N; i++) {
    let e = add(sub(goal[i], w.x[i]), shift, -(1 - authority));
    let tv = sub(goal[i], last[i]).map(v => clamp(v / dt, -4, 4));
    if (authority < .5) tv = cv;
    let a = add(e.map(v => v * kp), sub(tv, w.v[i]), kd);
    const m = len(a); if (m > cap) a = a.map(v => v * cap / m);
    acc.push(a); w.pull[i] = cap > 0 ? Math.min(m, cap) / 90 : 0;
    for (let k = 0; k < 3; k++) net[k] += a[k] * MASS[i];
  }
  w.goal = goal; w.dream = drawn;
  // The total push on the body has to come through his feet: upwards only, no more than his
  // muscles can press, and sideways only as far as his slippers grip.
  const press = clamp(net[1], 0, TOTAL * G * 3.1 * S) * w.contact * (authority > 0 ? 1 : 0);
  const side = Math.hypot(net[0], net[2]), grip = GRIP * (press + TOTAL * G * .05 * w.contact * authority);
  const k = side > grip ? grip / side : 1;
  const fix = [(net[0] * k - net[0]) / TOTAL, (press - net[1]) / TOTAL, (net[2] * k - net[2]) / TOTAL];

  const prev = w.x.map(p => p.slice());
  for (let i = 0; i < N; i++) {
    let a = add(add(acc[i], fix), g);
    if (w.grab && w.grab.i === i) {
      let pull = add(sub(w.grab.to, w.x[i]).map(v => v * 1500), w.v[i], -90);
      const m = len(pull), most = 1500; if (m > most) pull = pull.map(v => v * most / m);
      a = add(a, pull, 1 / (MASS[i] + 4));
    }
    w.v[i] = add(w.v[i], a, dt).map(v => v * (1 - .12 * dt));
    const s = len(w.v[i]); if (s > 18) w.v[i] = w.v[i].map(v => v * 18 / s);
    w.x[i] = add(w.x[i], w.v[i], dt);
  }
  for (const o of w.things) {
    o.age += dt; o.v = add(o.v, g, dt); o.x = add(o.x, o.v, dt);
    if (over(o.x) && o.x[1] < o.r && o.x[1] > -.4) {
      o.x[1] = o.r; if (o.v[1] < 0) o.v[1] *= -o.bounce;
      const f = Math.max(0, 1 - (o.kind === 'clock' ? 1.6 : 4) * dt); o.v[0] *= f; o.v[2] *= f;
    }
  }
  w.things = w.things.filter(o => o.x[1] > -9 && o.age < 16);

  // --- bones, bed and flying objects ---
  for (let it = 0; it < 10; it++) {
    for (const [a, b, lo, hi] of w.links) {
      const A = w.x[a], B = w.x[b], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const err = d < lo ? d - lo : d > hi ? d - hi : 0; if (!err) continue;
      const ia = 1 / MASS[a], ib = 1 / MASS[b], q = err / d / (ia + ib);
      A[0] += dx * q * ia; A[1] += dy * q * ia; A[2] += dz * q * ia;
      B[0] -= dx * q * ib; B[1] -= dy * q * ib; B[2] -= dz * q * ib;
    }
    for (let i = 0; i < N; i++) {
      const p = w.x[i], depth = RADIUS[i] - p[1];
      if (depth <= 0 || p[1] < -.35 || !over(p)) continue;
      p[1] = RADIUS[i];
      const sx = p[0] - prev[i][0], sz = p[2] - prev[i][2], s = Math.hypot(sx, sz);
      const hold = Math.min(1, (depth * .8 + .00025) / (s || 1));
      p[0] -= sx * hold; p[2] -= sz * hold;
    }
  }
  for (const o of w.things) for (const [a, b, r] of BONES) {
    const A = w.x[a], B = w.x[b], ab = sub(B, A);
    const t = clamp(dot(sub(o.x, A), ab) / (dot(ab, ab) || 1), 0, 1), q = add(A, ab, t), n = sub(o.x, q), d = len(n);
    const gap = r + o.r - d; if (gap <= 0 || d < 1e-6) continue;
    const u = n.map(v => v / d), va = mix(w.v[a], w.v[b], t), rel = dot(sub(o.v, va), u);
    const mb = 24, inv = 1 / o.m + 1 / mb;                      // a limb hits with some of the body behind it
    o.x = add(o.x, u, gap * (1 / o.m) / inv);
    const back = gap * (1 / mb) / inv; w.x[a] = add(w.x[a], u, -back * (1 - t)); w.x[b] = add(w.x[b], u, -back * t);
    if (rel < 0) {
      const j = -rel * 1.25 / inv; o.v = add(o.v, u, j / o.m);
      for (let i = 0; i < N; i++) prev[i] = add(prev[i], u, .7 * j / TOTAL * dt);   // most goes to the whole man
      prev[a] = add(prev[a], u, .4 * j / mb * (1 - t) * dt); prev[b] = add(prev[b], u, .4 * j / mb * t * dt);
      if (rel < -2 && !o.hit) { o.hit = true; w.hits.push({ kind: o.kind, x: q, speed: -rel }); }
    }
  }
  for (let i = 0; i < N; i++) w.v[i] = sub(w.x[i], prev[i]).map(v => v / dt);
  if (centre(w)[1] < -9) { if (w.state === 'walk') fall(w); respawn(w); }
  return w;
}

export function run(w, seconds, each) { for (let i = 0, n = Math.round(seconds * 120); i < n; i++) { step(w); each?.(w, i); } return w; }
