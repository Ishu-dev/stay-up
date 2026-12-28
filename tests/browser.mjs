// Opens the page in Chrome with a mouse and with a finger. Usage: node tests/browser.mjs [url] [folder for pictures]
// Needs playwright-core and Chrome. Set PLAYWRIGHT to the package's index.js if it is not installed here.
import assert from 'node:assert/strict';
const pw = await import(process.env.PLAYWRIGHT ?? 'playwright-core'); const { chromium } = pw.default ?? pw;
const url = process.argv[2] ?? 'http://localhost:8487/', out = process.argv[3];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
try {
  for (const [name, view] of [['desktop', { viewport: { width: 1280, height: 760 } }], ['phone', { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]]) {
    const page = await (await browser.newContext(view)).newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('requestfailed', r => errors.push(r.url()));
    await page.goto(url); await page.waitForFunction(() => window.stayUp); await page.waitForTimeout(2500);
    const read = f => page.evaluate(f), snap = n => out && page.screenshot({ path: `${out}/${name}-${n}.png` });
    const fps = await read(() => new Promise(r => { let n = 0; const t = performance.now(); requestAnimationFrame(function f() { n++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(n); }); }));
    assert.equal(await read(() => stayUp.world.state), 'walk'); await snap('walk');
    assert.ok(await read(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    const chest = await read(() => stayUp.joint('chest')), watch = read(() => new Promise(done => { let most = 0; const t = performance.now(); requestAnimationFrame(function f() { most = Math.max(most, Math.hypot(...stayUp.world.v[1])); performance.now() - t < 1500 ? requestAnimationFrame(f) : done(most); }); }));
    name === 'phone' ? await page.touchscreen.tap(...chest) : await page.mouse.click(...chest);
    await page.waitForTimeout(250); await snap('shove'); const most = await watch; assert.ok(most > 1.8, `the shove landed, chest reached ${most} m/s`);
    // yank a hand
    if (name === 'desktop') {
      await page.waitForFunction(() => stayUp.world.state === 'walk' && stayUp.world.stagger < .5, null, { timeout: 9000 });
      let held = false;                        // he keeps walking, so allow a few tries at catching the hand
      for (let i = 0; i < 6 && !held; i++) {
        const h = await read(() => stayUp.joint('haL')); await page.mouse.move(...h); await page.mouse.down(); await page.mouse.move(h[0] + 90, h[1] - 90, { steps: 5 });
        held = await read(() => !!stayUp.world.grab); if (held) { await page.waitForTimeout(500); await snap('yank'); } await page.mouse.up();
      }
      assert.ok(held, 'the hand can be held'); assert.equal(await read(() => stayUp.world.grab), null);
    }
    // tip the bed
    if (name === 'desktop') { await page.mouse.move(60, 300); await page.mouse.down(); await page.mouse.move(330, 330, { steps: 4 }); await page.waitForTimeout(900); }
    else { const c = await page.context().newCDPSession(page); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 40, y: 220 }] }); for (const x of [80, 130, 190]) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 225 }] }); await page.waitForTimeout(900); page.c = c; }
    assert.ok(await read(() => stayUp.world.tilt[0]) > .15, 'the bed tipped'); await snap('tip');
    name === 'desktop' ? await page.mouse.up() : await page.c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.click('#clock'); await page.waitForTimeout(450); await snap('clock');
    // limp, then strong again
    await page.locator('#muscle').fill('0'); await page.waitForTimeout(2200); await snap('limp');
    assert.equal(await read(() => stayUp.world.state), 'down'); await page.locator('#muscle').fill('80');
    await page.waitForFunction(() => stayUp.world.state === 'rise', null, { timeout: 9000 }); await page.waitForTimeout(900); await snap('rise');
    await page.waitForFunction(() => stayUp.world.state === 'walk', null, { timeout: 12000 });
    assert.deepEqual(errors, []); console.log(name, 'passed,', fps, 'frames a second');
  }
} finally { await browser.close(); }
