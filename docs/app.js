import * as THREE from './lib/three.module.min.js';
import { I, BED, createWorld, step, shove, throwThing, centre, lean } from './body.js';

const $ = id => document.getElementById(id);
const canvas = $('stage');
const world = createWorld({ strength: .8 });
const V = (a = [0, 0, 0]) => new THREE.Vector3(...a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, .1, 120);

// ---------- a comic-book night ----------
const paint = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
scene.background = paint(16, 512, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h);
  [[0, '#122a42'], [.38, '#275a6c'], [.62, '#6f9a90'], [.8, '#e3b27a'], [1, '#d9805c']].forEach(a => s.addColorStop(...a)); g.fillStyle = s; g.fillRect(0, 0, w, h); });
const ramp = new THREE.DataTexture(new Uint8Array([95, 170, 255, 255].flatMap(v => [v, v, v, 255])), 4, 1); ramp.needsUpdate = true;
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
const toon = (color, map) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...(map ? { map } : {}) });
const INK = new THREE.MeshBasicMaterial({ color: '#14283b', side: THREE.BackSide });
const lined = (geo, mat, line = .014, parent) => {       // a shape with an ink outline
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
  if (line) { const o = geo.clone(), p = o.attributes.position, n = o.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * line, p.getY(i) + n.getY(i) * line, p.getZ(i) + n.getZ(i) * line);
    m.add(new THREE.Mesh(o, INK)); }
  parent?.add(m); return m; };
const ball = (r, mat, line, parent) => lined(new THREE.SphereGeometry(r, 28, 20), mat, line, parent);

scene.add(new THREE.HemisphereLight('#d9ecff', '#c98a68', 1.5));
const lamp = new THREE.DirectionalLight('#fff0cc', 2.6); lamp.position.set(5, 9, 5); lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048); Object.assign(lamp.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); lamp.shadow.normalBias = .03; lamp.shadow.radius = 2;
scene.add(lamp);

const moon = new THREE.Mesh(new THREE.CircleGeometry(5.2, 80), new THREE.MeshBasicMaterial({ map: paint(512, 512, (g, w) => {
  g.fillStyle = '#f7e6b8'; g.fillRect(0, 0, w, w); g.fillStyle = '#ecd193';
  [[150, 170, 60], [330, 120, 34], [360, 320, 74], [180, 370, 40], [250, 240, 22], [90, 280, 24]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); }) }));
moon.position.set(6.5, 4.6, -26); scene.add(moon);
const starGeo = new THREE.BufferGeometry(); { const p = []; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) p.push((r() - .5) * 60, r() * 20 - 2, -34 - r() * 6); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#f8ebcb', size: .13 })));
const clouds = [];
[[-9, -3.5, -9, 1.7], [9, -4, -8, 2], [0, -5.4, -11, 2.4], [-6, -5, 3, 1.4], [7, -5, 2, 1.5], [-15, -2, -20, 1.8], [14, -.5, -18, 1.5]].forEach(([x, y, z, k], n) => {
  const c = new THREE.Group(), m = toon(n % 2 ? '#f3d9b8' : '#fbeed2');
  [[0, 0, 0, 1], [1.1, -.15, .1, .75], [-1.1, -.2, 0, .8], [.45, .45, -.1, .7], [-.5, .35, .1, .6], [1.9, -.35, 0, .45], [-1.9, -.38, 0, .5]].forEach(([a, b, d, r]) => {
    const p = ball(r, m, .035, c); p.position.set(a, b, d); p.castShadow = false; });
  c.scale.set(k, k * .75, k); c.position.set(x, y, z); c.userData.x = x; clouds.push(c); scene.add(c); });

// ---------- the bed (its own frame: the physics lives in here) ----------
const bed = new THREE.Group(); scene.add(bed);
const cloth = ['#c94f3a', '#e5a93c', '#7ba08a', '#f3e2bd', '#2c5870', '#d98a6a', '#8c3f4d'];
const quilt = paint(1760, 1320, (g, w, h) => {
  const n = 8, m = 6, q = w / n; let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647; let was = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    let a = Math.floor(r() * 7); if (a === was) a = (a + 3) % 7; was = a; const b = (a + 1 + Math.floor(r() * 5)) % 7, x = i * q, y = j * q, kind = Math.floor(r() * 5);
    g.save(); g.beginPath(); g.rect(x, y, q, q); g.clip(); g.fillStyle = cloth[a]; g.fillRect(x, y, q, q); g.fillStyle = g.strokeStyle = cloth[b];
    if (kind === 0) for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) { g.beginPath(); g.arc(x + (u + .5) * q / 4, y + (v + .5) * q / 4, 13, 0, 7); g.fill(); }
    if (kind === 1) { g.lineWidth = 16; for (let u = -4; u < 9; u++) { g.beginPath(); g.moveTo(x + u * 40, y); g.lineTo(x + u * 40 + q, y + q); g.stroke(); } }
    if (kind === 2) { g.beginPath(); for (let u = 0; u < 16; u++) { const R = u % 2 ? 40 : 92, t = u * Math.PI / 8; g.lineTo(x + q / 2 + Math.cos(t) * R, y + q / 2 + Math.sin(t) * R); } g.fill(); }
    if (kind === 3) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + q, y); g.lineTo(x, y + q); g.fill(); }
    if (kind === 4) { g.lineWidth = 9; for (let u = 1; u < 6; u++) { g.beginPath(); g.moveTo(x + u * q / 6, y); g.lineTo(x + u * q / 6, y + q); g.moveTo(x, y + u * q / 6); g.lineTo(x + q, y + u * q / 6); g.stroke(); } }
    g.restore(); g.strokeStyle = '#fff4d8'; g.lineWidth = 4; g.setLineDash([15, 11]); g.strokeRect(x + 11, y + 11, q - 22, q - 22); g.setLineDash([]);
    g.strokeStyle = 'rgba(20,40,59,.55)'; g.lineWidth = 4; g.strokeRect(x, y, q, q);
  } });
function slab(x, z, h, r) { const s = new THREE.Shape(); const a = x - r, b = z - r;
  s.moveTo(-a, -z); s.lineTo(a, -z); s.quadraticCurveTo(x, -z, x, -b); s.lineTo(x, b); s.quadraticCurveTo(x, z, a, z); s.lineTo(-a, z); s.quadraticCurveTo(-x, z, -x, b); s.lineTo(-x, -b); s.quadraticCurveTo(-x, -z, -a, -z);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }); g.rotateX(Math.PI / 2); return g; }
lined(slab(BED.x, BED.z, .3, .35), toon('#b9452f'), .045, bed).position.y = -.004;
const top = new THREE.Mesh(new THREE.PlaneGeometry(BED.x * 2 - .16, BED.z * 2 - .16), toon('#ffffff', quilt)); top.rotation.x = -Math.PI / 2; top.position.y = .002; top.receiveShadow = true; bed.add(top);
lined(slab(BED.x - .1, BED.z - .1, .5, .3), toon('#f6e7c8'), .04, bed).position.y = -.3;
lined(slab(BED.x + .05, BED.z + .05, .28, .2), toon('#7a4a34'), .04, bed).position.y = -.8;
const wood = toon('#8a5238');
{ const s = new THREE.Shape(); s.moveTo(-4.5, -1); s.lineTo(-4.5, .75); s.bezierCurveTo(-4.2, 1.5, -2.6, 1.0, -1.7, 1.55); s.bezierCurveTo(-.8, 2.05, .8, 2.05, 1.7, 1.55); s.bezierCurveTo(2.6, 1.0, 4.2, 1.5, 4.5, .75); s.lineTo(4.5, -1); s.closePath();
  const h = lined(new THREE.ExtrudeGeometry(s, { depth: .18, bevelEnabled: false, curveSegments: 20 }), wood, .04, bed); h.position.set(0, 0, -BED.z - .32); }
for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = lined(new THREE.CylinderGeometry(.13, .1, 1.1, 16), wood, .03, bed); p.position.set(x * 4.2, -1.45, z * 3); ball(.19, toon('#e5a93c'), .03, p).position.y = -.6; }

// ---------- him ----------
const stripe = paint(64, 64, (g) => { g.fillStyle = '#f8ebcb'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#c94f3a'; g.fillRect(0, 0, 64, 30); });
stripe.wrapS = stripe.wrapT = THREE.RepeatWrapping;
const stripes = n => { const t = stripe.clone(); t.repeat.set(1, n); t.needsUpdate = true; return toon('#ffffff', t); };
const skin = toon('#e6a67c'), white = toon('#fff6e2'), black = new THREE.MeshBasicMaterial({ color: '#14283b' });
const at = n => V(world.x[I[n]]);
const limbs = [];
for (const S of 'LR') for (const [a, b, r, L, n] of [['sh', 'el', .078, .25, 3], ['el', 'ha', .07, .24, 3], ['hip', 'kn', .1, .37, 4], ['kn', 'an', .087, .37, 4]]) {
  limbs.push({ m: lined(new THREE.CapsuleGeometry(r, L, 6, 18), stripes(n), .014, bed), a: a + S, b: b + S }); }
const hands = [...'LR'].map(S => { const h = ball(.082, skin, .014, bed); const t = ball(.032, skin, .012, h); t.position.set(S === 'L' ? -.06 : .06, .04, .02); return { h, S }; });
const feet = [...'LR'].map(S => { const g = new THREE.Group(); bed.add(g);          // rabbit slippers
  const f = ball(.115, white, .015, g); f.scale.set(.85, .72, 1.5); f.position.z = .075;
  for (const x of [-1, 1]) { const e = ball(.038, white, .013, g); e.scale.set(.8, 2.5, .6); e.position.set(x * .045, .13, .06); e.rotation.set(-.6, 0, -x * .25);
    const y = new THREE.Mesh(new THREE.SphereGeometry(.013, 8, 8), black); y.position.set(x * .04, .055, .2); g.add(y); }
  const n = ball(.018, toon('#d9805c'), .006, g); n.position.set(0, .03, .245); return { g, S }; });
const torso = new THREE.Group(); bed.add(torso);
{ const p = [[0, -.13], [.13, -.12], [.215, -.03], [.245, .1], [.235, .22], [.215, .34], [.185, .44], [.11, .52], [0, .54]].map(a => new THREE.Vector2(...a));
  const b = lined(new THREE.LatheGeometry(new THREE.SplineCurve(p).getPoints(30), 32), stripes(6), .016, torso); b.scale.z = .86;
  const belly = ball(.19, stripes(5), .015, torso); belly.position.set(0, .11, .085);
  for (let i = 0; i < 3; i++) { const k = ball(.02, toon('#e5a93c'), .007, torso); k.position.set(0, .08 + i * .125, [.283, .235, .19][i]); } }
const head = new THREE.Group(); bed.add(head);
let lids, eyes, mouth;
{ ball(.185, skin, .016, head).scale.set(1, 1.02, .96);
  const nose = ball(.052, toon('#d9805c'), .011, head); nose.position.set(0, -.015, .195);
  for (const x of [-1, 1]) { ball(.045, skin, .012, head).position.set(x * .185, -.01, 0);
    const m = lined(new THREE.CapsuleGeometry(.03, .085, 5, 12), toon('#4a3029'), .009, head); m.position.set(x * .058, -.072, .175); m.rotation.set(0, x * .35, x * 1.15); }
  lids = new THREE.Group(); eyes = new THREE.Group(); head.add(lids, eyes);
  for (const x of [-1, 1]) { const l = new THREE.Mesh(new THREE.TorusGeometry(.034, .0075, 8, 16, Math.PI), black); l.position.set(x * .075, .045, .168); l.rotation.set(-.2, x * .42, Math.PI); lids.add(l);
    const e = ball(.046, white, .008, eyes); e.position.set(x * .075, .045, .15); const p = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 10), black); p.position.z = .038; e.add(p); }
  mouth = ball(.033, toon('#5c2430'), .006, head); mouth.position.set(0, -.125, .15);
  const band = lined(new THREE.TorusGeometry(.165, .034, 12, 32), white, .012, head); band.rotation.x = Math.PI / 2 - .12; band.position.set(0, .1, -.012); }
// The nightcap is a little rope of its own, five points long.
const cap = []; for (let i = 0; i < 6; i++) cap.push({ p: at('head').add(V([0, .12 + i * .09, 0])), o: at('head').add(V([0, .12 + i * .09, 0])) });
const capParts = [.155, .128, .1, .074, .05].map(r => lined(new THREE.CapsuleGeometry(r, .075, 5, 20), stripes(1), .013, bed));
const pom = ball(.075, white, .014, bed);

const Y = V([0, 1, 0]), basis = new THREE.Matrix4();
const between = (m, a, b) => { const d = b.clone().sub(a); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(Y, d.normalize()); };
const frame = (o, up, fwd) => { const z = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize(); basis.makeBasis(up.clone().cross(z), up, z); o.quaternion.setFromRotationMatrix(basis); };

// ---------- the dream: the animation he is trying to follow ----------
const ghostMat = new THREE.MeshBasicMaterial({ color: '#8ff5e0', transparent: true, opacity: .5, side: THREE.BackSide });
const ghost = new THREE.Group(); bed.add(ghost);
const gLimbs = limbs.map(l => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(l.a.startsWith('h') || l.a.startsWith('k') ? .145 : .125, l.a.startsWith('h') || l.a.startsWith('k') ? .37 : .245, 6, 16), ghostMat); ghost.add(m); return { m, a: l.a, b: l.b }; });
const gBody = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .3, 8, 24), ghostMat), gHead = new THREE.Mesh(new THREE.SphereGeometry(.25, 24, 18), ghostMat); ghost.add(gBody, gHead);
const threads = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false }));
threads.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 6), 3)); threads.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(18 * 6), 3)); threads.frustumCulled = false; threads.renderOrder = 5; ghost.add(threads);
ghost.children.forEach(m => { m.renderOrder = 4; });

// ---------- things to throw ----------
const thingMesh = new Map();
function makeThing(o) {
  const g = new THREE.Group();
  if (o.kind === 'pillow') { const geo = new THREE.SphereGeometry(.3, 28, 20), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v / .3), .62) * .3; p.setXYZ(i, f(p.getX(i)) * 1.15, p.getY(i) * .55, f(p.getZ(i)) * .85); }
    geo.computeVertexNormals(); lined(geo, toon(['#f8ebcb', '#bfe3dc', '#e8b99a'][Math.floor(Math.random() * 3)]), .016, g); }
  else { const b = lined(new THREE.CylinderGeometry(.18, .18, .12, 32), toon('#e5a93c'), .015, g); b.rotation.x = Math.PI / 2;
    const f = new THREE.Mesh(new THREE.CircleGeometry(.145, 32), white); f.position.z = .062; g.add(f);
    for (const [r, L] of [[.4, .1], [-1.1, .075]]) { const h = new THREE.Mesh(new THREE.PlaneGeometry(.018, L), black); h.position.set(Math.sin(r) * L / 2, Math.cos(r) * L / 2, .066); h.rotation.z = -r; g.add(h); }
    for (const x of [-1, 1]) { ball(.07, toon('#c94f3a'), .012, g).position.set(x * .12, .18, 0); ball(.03, toon('#c94f3a'), .01, g).position.set(x * .11, -.18, 0); } }
  g.userData.spin = V([Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3]); bed.add(g); return g;
}
const puffs = [];
function burst(x, clock) { for (let i = 0; i < (clock ? 7 : 12); i++) { const m = new THREE.Mesh(clock ? new THREE.OctahedronGeometry(.05) : new THREE.SphereGeometry(.035, 8, 6), clock ? new THREE.MeshBasicMaterial({ color: '#ffd869' }) : white);
  if (!clock) m.scale.set(.5, .2, 1.4); m.position.set(...x); bed.add(m); puffs.push({ m, v: V([Math.random() * 3 - 1.5, Math.random() * 2 + .4, Math.random() * 3 - 1.5]), t: 0, clock }); } }

function toss(kind, tapped) {
  const c = V(centre(world)); bed.localToWorld(c); const right = V([1, 0, 0]).applyQuaternion(camera.quaternion);
  const side = tapped ?? (Math.random() < .5 ? -1 : 1) * (.5 + Math.random() * .4);
  const from = c.clone().addScaledVector(right, side * 3.6).add(V([0, .5, 0])); from.z += 1.8;
  const aim = c.clone().add(V([0, .2, 0])), t = .4, vel = aim.clone().sub(from).divideScalar(t); vel.y += 9.8 * t / 2;
  vel.addScaledVector(bed.worldToLocal(c.clone()).sub(V(centre(world))), 0);
  bed.worldToLocal(from); vel.applyQuaternion(bed.quaternion.clone().invert()); vel.x += world.vel[0]; vel.z += world.vel[2];
  throwThing(world, kind, from.toArray(), vel.toArray()); used();
}

// ---------- hands on ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let drag = null;
const aimAt = e => { mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(mouse, camera); };
function nearestJoint(e) { let best = null, d = e.pointerType === 'touch' ? 44 : 32; const v = V();
  world.x.forEach((p, i) => { bed.localToWorld(v.set(...p)); const depth = v.clone(); v.project(camera); const s = Math.hypot((v.x - mouse.x) * innerWidth / 2, (v.y - mouse.y) * innerHeight / 2);
    if (s < d) { d = s; best = { i, depth }; } }); return best; }
canvas.addEventListener('pointerdown', e => { if (drag) return; aimAt(e); canvas.setPointerCapture(e.pointerId); const j = nearestJoint(e);
  drag = { id: e.pointerId, j, x: e.clientX, y: e.clientY, moved: false, tilt: aim.slice() };
  if (j) drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(V()), j.depth); });
canvas.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) { if (e.pointerType === 'mouse' && !drag) { aimAt(e); canvas.style.cursor = nearestJoint(e) ? 'pointer' : 'grab'; } return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 7) return; drag.moved = true; used(); canvas.style.cursor = 'grabbing';
  if (drag.j) { aimAt(e); const p = V(); if (ray.ray.intersectPlane(drag.plane, p)) { bed.worldToLocal(p); p.y = Math.max(.06, Math.min(p.y, 3.2)); world.grab = { i: drag.j.i, to: p.toArray() }; } }
  else { const k = 1.1 / Math.min(innerWidth, 900), lim = v => Math.max(-.5, Math.min(.5, v)); aim = [lim(drag.tilt[0] + dx * k), lim(drag.tilt[1] + dy * k)]; } });
const drop = e => { if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && e.type === 'pointerup') { if (drag.j) { const p = V(world.x[drag.j.i]), sx = bed.localToWorld(p.clone()).project(camera).x; const way = mouse.x > sx ? -1 : 1;
      shove(world, [way * 2.1, .2, -1.2], drag.j.i); burst(p.toArray(), true); }
    else toss('pillow', Math.sign(mouse.x || 1)); used(); }
  world.grab = null; if (!drag.j) aim = [0, 0]; drag = null; canvas.style.cursor = 'grab'; };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
let aim = [0, 0];
const used = () => { if (!used.t) used.t = setTimeout(() => $('hint').classList.add('gone'), 3500); };
$('pillow').onclick = () => toss('pillow'); $('clock').onclick = () => toss('clock');
$('dream').onclick = () => { ghost.visible = !ghost.visible; $('dream').setAttribute('aria-pressed', ghost.visible); $('dream').textContent = ghost.visible ? 'Dream shown' : 'Dream hidden'; };
addEventListener('keydown', e => { if (e.target.matches?.('input,button')) return; const k = e.key;
  if (k === 'p') toss('pillow'); else if (k === 'c') toss('clock'); else if (k === ' ') { shove(world, [3, .2, 0]); e.preventDefault(); }
  else if (k.startsWith('Arrow')) { aim = [{ ArrowLeft: -.42, ArrowRight: .42 }[k] ?? 0, { ArrowUp: -.42, ArrowDown: .42 }[k] ?? 0]; e.preventDefault(); } });
addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) aim = [0, 0]; });

const slider = $('muscle');
function setMuscle() { const s = slider.value / 100; world.strength = s; $('percent').textContent = slider.value + '%';
  $('means').textContent = s < .2 ? 'he folds' : s < .42 ? 'knees give way' : s < .7 ? 'loose, bends when hit' : s < .95 ? 'steady' : 'as stiff as he gets';
  const sag = (1 - s) * 34, x = s * 600, base = 14, y = u => base + sag * 4 * u * (1 - u);     // slack rope when limp, taut when strong
  let d = ''; for (let i = 0; i <= 40; i++) d += (i ? 'L' : 'M') + i * 15 + ' ' + (y(i / 40) + (1 - s) * 2.5 * Math.sin(i * 1.1)).toFixed(1);
  $('cordback').setAttribute('d', d); $('cordline').setAttribute('d', d);
  slider.style.setProperty('--sag', ((y(x / 600) - 32) * 56 / 64).toFixed(1) + 'px'); slider.setAttribute('aria-valuetext', `${slider.value} percent, ${$('means').textContent}`); }
slider.addEventListener('input', () => { setMuscle(); used(); }); setMuscle();

// ---------- draw ----------
const look = V([0, .5, 0]);
let sharp = 2, late = 0;
function size() { renderer.setPixelRatio(Math.min(devicePixelRatio, sharp)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
  const tall = camera.aspect < .8; moon.position.set(tall ? -1.5 : 7, tall ? 6.3 : 3.1, -26); moon.scale.setScalar(tall ? .62 : 1);
  camera.fov = camera.aspect < .8 ? 42 : 34; camera.updateProjectionMatrix(); }
addEventListener('resize', size); size();
let faceUp = 0;
function draw(dt) {
  bed.rotation.set(world.tilt[1], 0, -world.tilt[0]); bed.position.y = calm ? 0 : Math.sin(world.clock * .7) * .06; bed.updateMatrixWorld();
  limbs.forEach(l => between(l.m, at(l.a), at(l.b)));
  const pel = at('pelvis'), che = at('chest'), up = che.clone().sub(pel).normalize(), fwd = at('belly').sub(pel).normalize();
  torso.position.copy(pel); frame(torso, up, fwd);
  hands.forEach(({ h, S }) => { h.position.copy(at('ha' + S)).addScaledVector(at('ha' + S).sub(at('el' + S)).normalize(), .05); h.quaternion.copy(torso.quaternion); });
  feet.forEach(({ g, S }) => { const a = at('an' + S), t = at('to' + S).sub(a).normalize(); g.position.copy(a); g.position.y -= .005; frame(g, at('kn' + S).sub(a).normalize().multiplyScalar(-1).cross(t).cross(t).normalize().multiplyScalar(-1), t); if (V([0, 1, 0]).applyQuaternion(g.quaternion).dot(at('kn' + S).sub(a)) < 0) g.rotateZ(Math.PI); });
  const hp = at('head'), hu = hp.clone().sub(che).normalize(); head.position.copy(hp); frame(head, hu, fwd);
  const gone = world.state === 'down' ? (world.rest < .8 ? 1 : 0) : world.stagger > .95 ? 1 : 0; faceUp += (gone - faceUp) * Math.min(1, dt * 14);
  eyes.visible = faceUp > .3; eyes.scale.setScalar(.6 + faceUp * .5); lids.visible = !eyes.visible; mouth.scale.set(1, .35 + faceUp * 1.1 + .15 * Math.sin(world.clock * 2), .5);
  // cap
  const root = hp.clone().addScaledVector(hu, .13), h2 = Math.min(dt, .03); cap[0].p.copy(root); const second = root.clone().addScaledVector(hu, .1).addScaledVector(fwd, -.03); cap[1].p.lerp(second, .8);
  for (let i = 2; i < 6; i++) { const c = cap[i], v = c.p.clone().sub(c.o).multiplyScalar(.93); c.o.copy(c.p); c.p.add(v); c.p.y -= 9 * h2 * h2; c.p.addScaledVector(fwd, -1.2 * h2 * h2); }
  for (let k = 0; k < 6; k++) for (let i = 2; i < 6; i++) { const a = cap[i - 1].p, b = cap[i].p, d = b.clone().sub(a), L = d.length() || 1; b.addScaledVector(d, (.1 - L) / L);
    const o = b.clone().sub(hp), m = .235; if (o.length() < m) b.copy(hp).addScaledVector(o.normalize(), m); if (b.y < .08) b.y = .08; }
  capParts.forEach((m, i) => between(m, cap[i].p, cap[i + 1].p)); pom.position.copy(cap[5].p);
  // dream
  if (ghost.visible) { const G = n => V(world.dream[I[n]]); gLimbs.forEach(l => between(l.m, G(l.a), G(l.b))); between(gBody, G('pelvis'), G('chest')); gHead.position.copy(G('head'));
    ghostMat.opacity = world.state === 'down' ? .22 : .5; const p = threads.geometry.attributes.position, c = threads.geometry.attributes.color;
    for (let i = 0; i < 18; i++) { p.setXYZ(i * 2, ...world.x[i]); p.setXYZ(i * 2 + 1, ...world.dream[i]); const f = world.state === 'down' ? 0 : Math.min(1, world.pull[i] * 1.6); for (const k of [0, 1]) c.setXYZ(i * 2 + k, .55 + .45 * f, .95 - .75 * f, .85 - .75 * f); }
    p.needsUpdate = c.needsUpdate = true; }
  for (const [o, g] of thingMesh) if (!world.things.includes(o)) { bed.remove(g); thingMesh.delete(o); }
  for (const o of world.things) { let g = thingMesh.get(o); if (!g) thingMesh.set(o, g = makeThing(o)); g.position.set(...o.x); if (o.kind === 'pillow' && o.x[1] <= o.r + .01) { g.position.y -= .08; g.rotation.x *= .85; g.rotation.z *= .85; } else { const s = Math.min(1, Math.hypot(...o.v) / 6); g.rotation.x += g.userData.spin.x * dt * s; g.rotation.y += g.userData.spin.y * dt * s; g.rotation.z += g.userData.spin.z * dt * s; } }
  for (let i = puffs.length; i--;) { const p = puffs[i]; p.t += dt; p.v.y -= (p.clock ? 5 : 1.3) * dt; p.v.multiplyScalar(1 - 1.5 * dt); p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 5; if (p.t > 1) p.m.scale.multiplyScalar(.9); if (p.t > 1.5) { bed.remove(p.m); puffs.splice(i, 1); } }
  clouds.forEach((c, i) => { c.position.x = c.userData.x + (calm ? 0 : Math.sin(world.clock * .08 + i) * 1.2); });
  const tall = camera.aspect < .8, c = V(centre(world)); c.y = Math.max(-1, c.y); look.lerp(V([c.x * (tall ? .85 : .5), tall ? .15 : .25, c.z * .3]), Math.min(1, dt * 2.5));
  camera.position.set(look.x * .7, tall ? 4.4 : 3.5, (tall ? 11 : 11) + look.z * .5); camera.lookAt(look.x, look.y - (tall ? .5 : .35), look.z);
  renderer.render(scene, camera);
}
const say = () => world.x[0][1] < -.5 ? 'Falling out of bed' : world.state === 'down' ? (world.strength <= .3 ? 'Limp. He needs more muscle to get up' : 'Down') : world.state === 'rise' ? 'Getting up' : world.grab ? 'Being pulled' : world.stagger > .8 ? 'Stumbling' : 'Asleep, walking';
let last = 0, owed = 0, said = '', slow = 0;
export function tick(dt) {
  owed += dt; let n = 0;
  while (owed >= 1 / 120 && n++ < 8) { for (const k of [0, 1]) world.tilt[k] += (aim[k] - world.tilt[k]) * .035; step(world); owed -= 1 / 120; for (const h of world.hits) burst(h.x, h.kind === 'clock'); }
  if (n > 8) owed = 0;
  draw(dt); slow += dt; if (slow > .1) { slow = 0; const s = say(); if (s !== said) $('state').textContent = said = s; $('time').textContent = Math.floor(world.upright) + ' s'; $('falls').textContent = world.falls; }
}
const film = new URLSearchParams(location.search).has('film');
if (!film) requestAnimationFrame(function loop(t) { const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; tick(dt);
  late = dt > .028 ? late + 1 : Math.max(0, late - 1); if (late > 45 && sharp > 1) { sharp = sharp > 1.5 ? 1.5 : 1; late = 0; size(); }   // slow device: draw fewer pixels
  requestAnimationFrame(loop); });
window.stayUp = { world, tick, toss, setAim: a => { aim = a; }, joint: n => { const v = bed.localToWorld(at(n)).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; } };
