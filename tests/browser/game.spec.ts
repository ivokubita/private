import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({
    json: { current: { temperature_2m: -2, weather_code: 73, is_day: 1 } },
  }));
  await page.route('**/api/scores', async (route) => {
    const body = route.request().postDataJSON() as { score?: number } | null;
    await route.fulfill({ json: { best: Math.max(1250, body?.score ?? 0) } });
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
      if (image instanceof HTMLImageElement && /cat-(hit|poop|can)\.svg$/.test(image.src)) {
        canvas.dataset.lastReaction = new URL(image.src).pathname;
      }
      Reflect.apply(original, context, [image, ...args]);
    };
  });
  if (isMobile) {
    const toolkit = await page.locator('.toolkit').boundingBox();
    expect(toolkit).not.toBeNull();
    expect(toolkit!.y + toolkit!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  }
  for (const [name, art] of [['APPLE: The classic', 'cat-hit'], ['TIN CAN: Can-do attitude', 'cat-can'], ['STINK BOMB: The dirty trick', 'cat-poop']]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    const target = page.getByRole('button', { name: 'Throw at cat stealing an apple' }).first();
    await target.waitFor({ state: 'visible' });
    if (isMobile) await target.tap({ force: true });
    else await target.click({ force: true });
    await expect(page.locator('#feedback')).toContainText('bamboozled', { timeout: 2000 });
    await expect(page.locator('#game')).toHaveAttribute('data-last-reaction', `/art/${art}.svg`);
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
});

test('a full round saves the server record and supports a clean restart', async ({ page }) => {
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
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
  await expect(page.locator('#save-status')).toContainText('synced');
  expect(submitted).toEqual([100]);
  await expect(page.locator('#best')).toHaveText('0100');
  await page.getByRole('button', { name: 'One more round' }).click();
  await expect(page.locator('#stage')).toHaveAttribute('data-scene', 'mountains');
  await expect(page.locator('#score')).toHaveText('0000');
  await expect(page.locator('#timer')).toHaveText('01:00');
  await expect(page.locator('#best')).toHaveText('0100');
});

test('Czech language persists, live snow is applied, and combos show local jokes', async ({ page }) => {
  await page.getByRole('button', { name: 'Čeština', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  await expect(page.getByRole('heading', { name: 'Chraň si svá jablka.' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Jdeme na rošťárny' }).click();
  await expect(page.locator('#stage')).toHaveAttribute('data-weather', 'snow');
  await expect(page.locator('#scene-location')).toContainText('PRAHA');
  await expect(page.locator('#scene-location')).toContainText('Sníh');
  for (let hit = 0; hit < 2; hit++) {
    await page.clock.runFor(750);
    await page.locator('.target-button').first().click({ force: true });
    await page.clock.runFor(350);
  }
  await expect(page.locator('#combo')).toBeVisible();
  await expect(page.locator('#combo-message')).toContainText('DVOJITÁ PORCE OSTUDY');
  await page.getByRole('button', { name: 'Jak hrát' }).click();
  await expect(page.getByRole('dialog')).toContainText('Klávesnice');
});

test('server outage is explicit and saving can be retried', async ({ page }) => {
  await page.route('**/api/scores', (route) => route.fulfill({ status: 503, json: { error: 'Unavailable' } }));
  await page.reload();
  await expect(page.locator('#record-status')).toContainText('unavailable');
  await page.getByRole('button', { name: 'Let’s make mischief' }).click();
  await page.clock.fastForward(61000);
  await expect(page.locator('#save-status')).toContainText('Not saved to server');
  await expect(page.getByRole('button', { name: 'Retry saving record' })).toBeVisible();
  await page.route('**/api/scores', (route) => route.fulfill({ json: { best: 1250 } }));
  await page.getByRole('button', { name: 'Retry saving record' }).click();
  await expect(page.locator('#save-status')).toContainText('synced');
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
