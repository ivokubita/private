import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('test-language-initialized')) {
      localStorage.setItem('orchard-language', 'en');
      sessionStorage.setItem('test-language-initialized', '1');
    }
  });
  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({
    json: { current: { temperature_2m: -2, weather_code: 73, is_day: 1, wind_speed_10m: 14, wind_direction_10m: 270 } },
  }));
  let best = 1250;
  let leaderboard: { name: string; score: number }[] = [];
  await page.route('**/api/scores', async (route) => {
    const body = route.request().postDataJSON() as { score?: number; name?: string } | null;
    const score = body?.score ?? 0;
    const qualified = score > 0 && (leaderboard.length < 10 || score > leaderboard[leaderboard.length - 1].score);
    best = Math.max(best, score);
    if (body?.name && qualified) {
      leaderboard = [...leaderboard, { name: body.name.trim(), score }].sort((a, b) => b.score - a.score).slice(0, 10);
    }
    await route.fulfill({ json: { best, leaderboard, ...(body ? { qualified } : {}) } });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Let’s make mischief' })).toBeEnabled();
});

test('loads original artwork without errors and fits the viewport', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await expect(page.getByRole('heading', { name: 'Protect the good stuff.' })).toBeVisible();
  await expect(page.locator('#server-best')).toHaveText('1250');
  const dimensions = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
    images: [...document.images].every((image) => image.complete && image.naturalWidth > 0),
  }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport);
  expect(dimensions.images).toBe(true);
  expect(errors).toEqual([]);
});

test('tapping a cat scores points and shows a funny reaction for every item', async ({ page, isMobile }) => {
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    const context = canvas.getContext('2d')!;
    const original = context.drawImage.bind(context);
    context.drawImage = function(image: CanvasImageSource, ...args: number[]) {
      if (image instanceof HTMLImageElement) {
        const path = new URL(image.src).pathname;
        if (/cat-(hit|poop|can)\.svg$/.test(path)) canvas.dataset.lastReaction = path;
        if (/\/(apple|can|poop|icecream|snowball|horseshoe)\.svg$/.test(path)) canvas.dataset.lastThrownItem = path;
      }
      Reflect.apply(original, context, [image, ...args]);
    };
  });
  if (isMobile) {
    const toolkit = await page.locator('.toolkit').boundingBox();
    expect(toolkit).not.toBeNull();
    expect(toolkit!.y + toolkit!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    const stage = await page.locator('#stage').boundingBox();
    expect(stage!.height).toBeGreaterThan(page.viewportSize()!.height * 0.6);
  }
  for (const [name, art, item] of [
    ['APPLE: The classic', 'cat-hit', 'apple'],
    ['TIN CAN: Can-do attitude', 'cat-can', 'can'],
    ['STINK BOMB: The dirty trick', 'cat-poop', 'poop'],
    ['ICE CREAM: Meltdown', 'cat-hit', 'icecream'],
    ['SNOWBALL: Winter ammo', 'cat-hit', 'snowball'],
    ['HORSESHOE: Lucky throw', 'cat-hit', 'horseshoe'],
  ]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#held-item img')).toHaveAttribute('src', `/art/${item}.svg`);
    const target = page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first();
    await target.waitFor({ state: 'visible' });
    await target.focus();
    await target.press('Enter');
    await expect(page.locator('#feedback')).toContainText('bamboozled', { timeout: 2000 });
    await expect(page.locator('#game')).toHaveAttribute('data-last-reaction', `/art/${art}.svg`);
    await expect(page.locator('#game')).toHaveAttribute('data-last-thrown-item', `/art/${item}.svg`);
    await page.waitForTimeout(330);
  }
  expect(Number(await page.locator('#score').textContent())).toBeGreaterThanOrEqual(300);
});

test('pausing freezes time and help restores the correct play state', async ({ page }) => {
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  const time = await page.locator('#timer').textContent();
  await page.waitForTimeout(1100);
  await expect(page.locator('#timer')).toHaveText(time!);
  await page.getByRole('button', { name: 'Back to the mischief' }).click();
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Got it. Let’s cause trouble' }).click();
  await expect(page.locator('#pause-overlay')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Pause game', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Top 10', exact: true }).click();
  await expect(page.locator('#leaderboard-dialog')).toBeVisible();
  await expect(page.locator('#pause-overlay')).toBeVisible();
  await page.getByRole('button', { name: 'Close leaderboard' }).click();
  await expect(page.locator('#pause-overlay')).toBeHidden();
});

test('a full round saves the server record and supports a clean restart', async ({ page }) => {
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.runFor(250);
  const target = page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first();
  await target.click({ force: true });
  await page.clock.runFor(400);
  await expect(page.locator('#score')).toHaveText('0100');
  const submitted: number[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/scores') && request.method() === 'POST') {
      submitted.push((request.postDataJSON() as { score: number }).score);
    }
  });
  await page.clock.fastForward(60500);
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#result-rank-title')).toHaveText('Orchard Rookie');
  await expect(page.locator('#save-status')).toContainText('synced');
  expect(submitted).toEqual([100]);
  await expect(page.locator('#best')).toHaveText('0100');
  await page.getByRole('button', { name: 'One more round' }).click();
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'mountains');
  await expect(page.locator('#score')).toHaveText('0000');
  await expect(page.locator('#timer')).toHaveText('01:00');
  await expect(page.locator('#best')).toHaveText('0100');
});

test('Czech language persists, live snow is applied, and combos show local jokes', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('button', { name: 'Čeština', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  await expect(page.getByRole('heading', { name: 'Chraň si svá jablka.' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Jdeme na rošťárny' }).click();
  await expect(page.locator('#stage')).toHaveAttribute('data-weather', 'snow');
  await expect(page.locator('#scene-location')).toContainText('PRAHA');
  await expect(page.locator('#scene-location')).toContainText('Sníh');
  const stageBefore = await page.locator('#stage').boundingBox();
  for (let hit = 0; hit < 2; hit++) {
    await page.clock.runFor(750);
    await page.locator('.target-button').first().click({ force: true });
    await page.clock.runFor(350);
  }
  await expect(page.locator('#combo')).toBeVisible();
  await expect(page.locator('#combo-message')).toContainText('DVOJITÁ PORCE OSTUDY');
  const stage = await page.locator('#stage').boundingBox();
  const combo = await page.locator('#combo').boundingBox();
  expect(stage).not.toBeNull();
  expect(combo).not.toBeNull();
  expect(stage).toEqual(stageBefore);
  expect(combo!.y).toBeGreaterThanOrEqual(stage!.y + stage!.height);
  expect(await page.locator('#stage #combo').count()).toBe(0);
  if (isMobile) {
    await page.locator('#combo-message').evaluate((node) => {
      node.textContent = 'JABLKO NEPADÁ DALEKO. PLECHOVKA ANO!';
    });
    const toolkit = await page.locator('.toolkit').boundingBox();
    expect(toolkit).not.toBeNull();
    expect(toolkit!.y + toolkit!.height).toBeLessThanOrEqual(568);
  }
  await page.getByRole('button', { name: 'Jak hrát' }).click();
  await expect(page.getByRole('dialog')).toContainText('Klávesnice');
});

test('server outage is explicit and saving can be retried', async ({ page }) => {
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.reload();
  await expect(page.locator('#record-status')).toContainText('unavailable');
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.fastForward(61000);
  await expect(page.locator('#result-rank-title')).toHaveText('Zen Gardener');
  await expect(page.locator('#save-status')).toContainText('Not saved to server');
  await expect(page.getByRole('button', { name: 'Retry saving record' })).toBeVisible();
  await page.route('**/api/scores', (route) => route.fulfill({ json: { best: 1250, leaderboard: [], qualified: false } }));
  await page.getByRole('button', { name: 'Retry saving record' }).click();
  await expect(page.locator('#save-status')).toContainText('synced');
});

test('new visitors start in Czech and an English choice persists', async ({ page }) => {
  await page.evaluate(() => localStorage.removeItem('orchard-language'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  await expect(page).toHaveTitle('Sejmi kočku — Chraň si svá jablka.');
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Let’s make mischief' })).toBeEnabled();
});

test('wind-driven scenery pauses with the game and respects reduced motion', async ({ page }) => {
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await expect(page.locator('#stage')).toHaveAttribute('data-wind', 'east');
  const leaf = page.locator('.ambient-leaf').first();
  await expect(leaf).toBeVisible();
  expect(await leaf.evaluate((node) => getComputedStyle(node).animationPlayState)).toBe('running');
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  expect(await leaf.evaluate((node) => getComputedStyle(node).animationPlayState)).toBe('paused');
  await page.getByRole('button', { name: 'Back to the mischief' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await leaf.evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
});

test('a qualifying score can be named and appears safely in the shared top 10', async ({ page }) => {
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.runFor(250);
  await page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first().click({ force: true });
  await page.clock.runFor(400);
  await expect(page.locator('#score')).toHaveText('0100');
  await page.clock.fastForward(60500);
  await expect(page.locator('#leaderboard-form')).toBeVisible();
  await page.getByLabel('Public nickname (up to 20 characters)').fill('<img src=x>');
  await page.getByRole('button', { name: 'Save my score' }).click();
  await expect(page.locator('#leaderboard-submit-status')).toContainText('on the leaderboard');
  await expect(page.locator('#leaderboard-form')).toBeHidden();
  await page.getByRole('button', { name: 'View top 10' }).click();
  await expect(page.locator('#leaderboard-list li')).toHaveCount(1);
  await expect(page.locator('#leaderboard-list')).toContainText('<img src=x>');
  expect(await page.locator('#leaderboard-list img').count()).toBe(0);
  await page.getByRole('button', { name: 'Close leaderboard' }).click();
  await page.getByRole('button', { name: 'One more round' }).click();
  await page.clock.fastForward(60500);
  await expect(page.locator('#leaderboard-form')).toBeHidden();
});

test('a previous personal best cannot qualify a lower current score', async ({ page }) => {
  const leaderboard = Array.from({ length: 10 }, (_, index) => ({ name: `Player ${index}`, score: 1100 - index * 100 }));
  await page.evaluate(() => localStorage.setItem('orchard-personal-best', '5000'));
  await page.route('**/api/scores', (route) => route.fulfill({
    json: { best: 5000, leaderboard, ...(route.request().method() === 'POST' ? { qualified: true } : {}) },
  }));
  await page.reload();
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.runFor(250);
  await page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first().click({ force: true });
  await page.clock.runFor(400);
  await expect(page.locator('#score')).toHaveText('0100');
  await page.clock.fastForward(60500);
  await expect(page.locator('#save-status')).toContainText('synced');
  await expect(page.locator('#leaderboard-form')).toBeHidden();
});

test('retrying an uncertain named submission reuses its identifier', async ({ page }) => {
  const attempts: { score: number; name: string; submissionId: string }[] = [];
  await page.route('**/api/scores', async (route) => {
    const body = route.request().postDataJSON() as { score: number; name?: string; submissionId?: string } | null;
    if (body?.name && body.submissionId) {
      attempts.push({ score: body.score, name: body.name, submissionId: body.submissionId });
      if (attempts.length === 1) {
        await route.fulfill({ status: 503, json: { error: 'Response lost' } });
        return;
      }
      await route.fulfill({ json: { best: 1250, leaderboard: [{ name: body.name, score: body.score }], qualified: true } });
      return;
    }
    await route.fulfill({ json: { best: 1250, leaderboard: [], ...(body ? { qualified: true } : {}) } });
  });
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.runFor(250);
  await page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first().click({ force: true });
  await page.clock.runFor(400);
  await expect(page.locator('#score')).toHaveText('0100');
  await page.clock.fastForward(60500);
  await page.getByLabel('Public nickname (up to 20 characters)').fill('Eva');
  await page.getByRole('button', { name: 'Save my score' }).click();
  await expect(page.locator('#leaderboard-submit-status')).toContainText('Could not save');
  await expect(page.getByLabel('Public nickname (up to 20 characters)')).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'Save my score' }).click();
  await expect(page.locator('#leaderboard-submit-status')).toContainText('on the leaderboard');
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
});

test('the server can reject a score overtaken while the player enters a name', async ({ page }) => {
  const leaderboard = Array.from({ length: 10 }, (_, index) => ({ name: `Player ${index}`, score: 2000 - index * 100 }));
  await page.route('**/api/scores', (route) => {
    const body = route.request().postDataJSON() as { name?: string } | null;
    return route.fulfill({ json: body?.name
      ? { best: 2000, leaderboard, qualified: false }
      : { best: 1250, leaderboard: [], ...(body ? { qualified: true } : {}) } });
  });
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.runFor(250);
  await page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first().click({ force: true });
  await page.clock.runFor(400);
  await expect(page.locator('#score')).toHaveText('0100');
  await page.clock.fastForward(60500);
  await page.getByLabel('Public nickname (up to 20 characters)').fill('Eva');
  await page.getByRole('button', { name: 'Save my score' }).click();
  await expect(page.locator('#leaderboard-submit-status')).toContainText('moved ahead');
  await expect(page.locator('#leaderboard-form')).toBeHidden();
});

test('new animals appear, can be hit, and produce their own reaction', async ({ page }) => {
  await page.addInitScript(() => {
    const fixed = sessionStorage.getItem('test-random');
    if (fixed) Math.random = () => Number(fixed);
  });
  for (const [random, animal] of [['0.65', 'monkey'], ['0.8', 'bat'], ['0.86', 'crocodile'], ['0.95', 'mouse']]) {
    await page.evaluate((value) => sessionStorage.setItem('test-random', value), random);
    await page.reload();
    await page.getByRole('button', { name: 'Let’s make mischief' }).click();
    await page.clock.runFor(750);
    const target = page.getByRole('button', { name: `Throw at ${animal} stealing an apple` }).first();
    await expect(target).toBeVisible();
    await target.click({ force: true });
    await page.clock.runFor(400);
    await expect(page.locator('#feedback')).toContainText(`${animal[0].toUpperCase()}${animal.slice(1)} bamboozled`);
    expect(Number(await page.locator('#score').textContent())).toBeGreaterThan(0);
  }
});

test('can hits ring and poop hits splat when sound is enabled', async ({ page }) => {
  const available = await page.evaluate(() => Boolean(window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext));
  test.skip(!available, 'This Playwright WebKit build does not provide Web Audio.');
  await page.evaluate(() => {
    const counts = { oscillators: 0, buffers: 0 };
    Object.assign(window, { testSoundCounts: counts });
    const AudioConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioConstructor) throw new Error('Web Audio is not available.');
    const createOscillator = AudioConstructor.prototype.createOscillator;
    const createBuffer = AudioConstructor.prototype.createBuffer;
    AudioConstructor.prototype.createOscillator = function () {
      counts.oscillators++;
      return createOscillator.call(this);
    };
    AudioConstructor.prototype.createBuffer = function (channels, length, sampleRate) {
      counts.buffers++;
      return createBuffer.call(this, channels, length, sampleRate);
    };
  });
  const counts = () => page.evaluate(() => (window as Window & { testSoundCounts: { oscillators: number; buffers: number } }).testSoundCounts);
  await page.getByRole('button', { name: 'Turn sound on' }).click();
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.runFor(250);
  await page.getByRole('button', { name: 'TIN CAN: Can-do attitude' }).click();
  const beforeCan = await counts();
  await page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first().click({ force: true });
  await page.clock.runFor(400);
  const afterCan = await counts();
  expect(afterCan.oscillators - beforeCan.oscillators).toBeGreaterThanOrEqual(4);
  expect(afterCan.buffers).toBe(beforeCan.buffers);
  await page.clock.runFor(600);
  await page.getByRole('button', { name: 'STINK BOMB: The dirty trick' }).click();
  await page.locator('.target-button').first().click({ force: true });
  await page.clock.runFor(400);
  expect((await counts()).buffers).toBeGreaterThan(afterCan.buffers);
});

test('the intro links to the top 10 and enabled sound plays background music', async ({ page }) => {
  await page.getByRole('button', { name: 'View top 10' }).click();
  await expect(page.getByRole('dialog')).toContainText('Top 10');
  await page.getByRole('button', { name: 'Close leaderboard' }).click();
  const available = await page.evaluate(() => Boolean(window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext));
  test.skip(!available, 'This Playwright WebKit build does not provide Web Audio.');
  await page.evaluate(() => {
    const counts = { oscillators: 0 };
    Object.assign(window, { testMusicCounts: counts });
    const AudioConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioConstructor) throw new Error('Web Audio is not available.');
    const createOscillator = AudioConstructor.prototype.createOscillator;
    AudioConstructor.prototype.createOscillator = function () {
      counts.oscillators++;
      return createOscillator.call(this);
    };
  });
  const oscillators = () => page.evaluate(() => (window as Window & { testMusicCounts: { oscillators: number } }).testMusicCounts.oscillators);
  await page.getByRole('button', { name: 'Turn sound on' }).click();
  await page.clock.runFor(300);
  const started = await oscillators();
  expect(started).toBeGreaterThan(2);
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(250);
    await page.clock.runFor(250);
  }
  expect(await oscillators()).toBeGreaterThan(started);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.clock.runFor(300);
  const stopped = await oscillators();
  await page.clock.runFor(1000);
  expect(await oscillators()).toBe(stopped);
});

test('keyboard users can select, target, throw, and pause', async ({ page }) => {
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.keyboard.press('2');
  await expect(page.getByRole('button', { name: 'TIN CAN: Can-do attitude' })).toHaveAttribute('aria-pressed', 'true');
  const target = page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first();
  await target.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#feedback')).toContainText('bamboozled');
  await page.keyboard.press('p');
  await expect(page.locator('#pause-overlay')).toBeVisible();
  await page.keyboard.press('p');
  await expect(page.locator('#pause-overlay')).toBeHidden();
});
