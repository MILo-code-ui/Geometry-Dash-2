import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const htmlPath = resolve('index.html');
const server = createServer(async (_req, res) => {
  try {
    const html = await readFile(htmlPath);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
  } catch {
    res.writeHead(500);
    res.end('Could not load game');
  }
});
await new Promise((resolveListen, reject) => {
  server.once('error', reject);
  server.listen(4173, '127.0.0.1', resolveListen);
});

let browser;
const failures = [];
try {
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(error.message));
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  await page.locator('#profile').waitFor({ state: 'visible' });

  // Signup, duplicate-name protection, and normal login.
  await page.locator('#profileName').fill('TestPilot');
  await page.locator('#profileForm button[type="submit"]').click();
  await page.locator('#home.active').waitFor();
  let store = await page.evaluate(() => JSON.parse(localStorage.getItem('neondash-profiles')));
  assert.equal(store.profiles.length, 1, 'signup should create one local profile');
  assert.equal(store.profiles[0].name, 'TestPilot');

  await page.locator('[data-page="profile"]').first().click();
  await page.locator('#profileName').fill('testpilot');
  await page.locator('#profileForm button[type="submit"]').click();
  assert.match(await page.locator('#profileMessage').textContent(), /already exists/i);

  await page.locator('#loginName').fill('TestPilot');
  await page.locator('#loginForm button[type="submit"]').click();
  await page.locator('#home.active').waitFor();

  // Reserved administrator name must stop at the secure-verification placeholder.
  await page.locator('[data-page="profile"]').first().click();
  await page.locator('#loginName').fill('Nguyen Long');
  await page.locator('#loginForm button[type="submit"]').click();
  await page.locator('#adminGate').waitFor({ state: 'visible' });
  assert.match(await page.locator('#adminGateStatus').textContent(), /unavailable/i);
  store = await page.evaluate(() => JSON.parse(localStorage.getItem('neondash-profiles')));
  assert.equal(store.activeId, null, 'admin-name attempt must not create a normal session');

  await page.locator('#loginName').fill('TestPilot');
  await page.locator('#loginForm button[type="submit"]').click();
  await page.locator('#home.active').waitFor();

  // Official level, pause/resume, and exit.
  await page.locator('#startBtn').click();
  await page.locator('[data-stage="0"]').click();
  await page.locator('#play.active').waitFor();
  assert.equal(await page.locator('#game').evaluate(el => document.activeElement === el), true, 'game canvas should receive keyboard focus when a run starts');
  await page.waitForTimeout(500);
  await page.locator('#pauseBtn').click();
  assert.equal(await page.locator('#resultTitle').textContent(), 'PAUSED');
  await page.locator('#again').click();
  await page.locator('#gameModal').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#game').evaluate(el => document.activeElement === el), true, 'game canvas should regain focus after resume');
  await page.locator('#play [data-page="levels"]').click();
  await page.locator('#levels.active').waitFor();

  // Editor triple-spike placement, undo/redo, save, import, export, and test.
  await page.locator('#levelGrid [data-page="editor"]').click();
  await page.locator('#editor.active').waitFor();
  const editorToolValues = await page.locator('#tool option').evaluateAll(options => options.map(option => option.value));
  assert.equal(new Set(editorToolValues).size, editorToolValues.length, 'editor tool choices must not be duplicated');
  assert.ok(editorToolValues.includes('triple'), 'triple spike must be selectable');
  await page.locator('#tool').selectOption('triple');
  await page.locator('#editorTimelineScroll').waitFor({ state: 'visible' });
  assert.ok(Number(await page.locator('#editorTimelineScroll').getAttribute('max')) > 0, 'editor should expose a usable timeline scrollbar');
  await page.locator('#editorCanvas').click({ position: { x: 240, y: 260 } });
  await page.locator('#tool').selectOption('block');
  await page.locator('#editorCanvas').click({ position: { x: 440, y: 260 } });
  await page.keyboard.press('Control+Z');
  await page.locator('#editorCanvas').click({ position: { x: 240, y: 260 } }); // Select only; this must not erase redo history.
  await page.locator('#redo').click();
  await page.locator('#saveLevel').click();
  await page.locator('#myLevels').getByText('MY FIRST LEVEL').waitFor();
  const savedObjectCount = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('neondash-profiles'));
    return s.profiles.find(p => p.name === 'TestPilot').data.custom[0].objects.length;
  });
  assert.equal(savedObjectCount, 2, 'selecting an object must preserve the redo stack');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportLevel').click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /\.json$/i);

  await page.locator('#importLevel').setInputFiles({
    name: 'smoke-test-level.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      name: 'MODE GAUNTLET',
      objects: [
        { type: 'portal', x: 0, mode: 'ship' },
        { type: 'portal', x: 300, mode: 'ball' },
        { type: 'portal', x: 600, mode: 'ufo' },
        { type: 'portal', x: 900, mode: 'wave' },
        { type: 'portal', x: 1200, mode: 'robot' },
        { type: 'portal', x: 1500, mode: 'spider' },
        { type: 'portal', x: 1800, mode: 'cube' }
      ]
    }))
  });
  await page.waitForFunction(() => document.querySelector('#editorMessage')?.textContent.includes('Imported 7 objects'));
  assert.match(await page.locator('#editorMessage').textContent(), /Imported 7 objects/i);

  const beforeTestAttempts = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('neondash-profiles'));
    return s.profiles.find(p => p.name === 'TestPilot').data.stats.attempts;
  });
  await page.locator('#testLevel').click();
  await page.locator('#play.active').waitFor();
  assert.equal(await page.locator('#playingName').textContent(), 'MODE GAUNTLET');
  for (const mode of ['SHIP MODE', 'BALL MODE', 'UFO MODE', 'WAVE MODE', 'ROBOT MODE', 'SPIDER MODE', 'CUBE MODE']) {
    await page.waitForFunction(expected => document.querySelector('#modeLabel')?.textContent === expected, mode, { timeout: 5000 });
  }
  const afterTestAttempts = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('neondash-profiles'));
    return s.profiles.find(p => p.name === 'TestPilot').data.stats.attempts;
  });
  assert.equal(afterTestAttempts, beforeTestAttempts, 'editor test runs must not increase attempts');

  // A narrow viewport must still load and allow account creation.
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  mobile.on('pageerror', error => failures.push('mobile: ' + error.message));
  await mobile.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  await mobile.locator('#profileName').fill('MobilePilot');
  await mobile.locator('#profileForm button[type="submit"]').click();
  await mobile.locator('#home.active').waitFor();
  assert.equal(await mobile.locator('#app').evaluate(el => el.scrollWidth <= window.innerWidth), true,
    'mobile layout should not overflow horizontally');

  assert.deepEqual(failures, [], 'browser should not produce uncaught JavaScript errors');
  console.log('NEON DASH browser smoke tests passed.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
