import { expect, test } from '@playwright/test';

async function boot(page, request, motion = 'full') {
  await page.setViewportSize({ width: 1440, height: 900 });
  const response = await request.post('/api/auth/register', { data: {
    username: `feedback${Date.now()}${Math.random().toString(36).slice(2, 6)}`, password: 'feedback-test-only',
  } });
  expect(response.status()).toBe(201);
  const { token } = await response.json();
  await page.addInitScript(({ token, motion }) => {
    localStorage.setItem('tasknook.token', token);
    localStorage.setItem('tasknook.motion', motion);
    localStorage.setItem('tasknook.isoPreview', '0');
    localStorage.setItem('tasknook.music.on', '0');
    localStorage.setItem('tasknook.autoResumeMusic', '0');
  }, { token, motion });
  await page.goto('/');
  await expect(page.locator('.focus-hud')).toHaveCSS('opacity', '1', { timeout: 15000 });
  await expect(page.locator('.dock-shell')).toHaveCSS('opacity', '1');
}

test('timer confirms changes once, preserves its button, and expands its existing surface', async ({ page, request }, info) => {
  await boot(page, request);
  const start = page.getByRole('button', { name: 'Start focusing', exact: true });
  const control = await start.elementHandle();
  await start.focus(); await start.press('Enter');
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  await expect(pause).toBeFocused();
  expect(await pause.evaluate((node, original) => node === original, control)).toBe(true);
  await expect.poll(() => pause.evaluate(node => node.getAnimations().some(a => a.effect.getKeyframes().some(k => k.scale)))).toBe(true);
  await expect.poll(() => pause.evaluate(node => node.getAnimations().length)).toBe(0);
  const clock = page.locator('.focus-card-surface p.tabular-nums');
  const previous = await clock.textContent();
  await expect(clock).not.toHaveText(previous);
  expect(await pause.evaluate(node => node.getAnimations().length)).toBe(0);
  await pause.click();
  const surface = page.locator('.focus-card-surface');
  const before = await surface.boundingBox();
  const options = page.getByRole('button', { name: 'Timer options' });
  await options.click();
  const stopwatch = page.getByRole('button', { name: 'Stopwatch', exact: true });
  await expect(stopwatch).toBeVisible();
  const original = await stopwatch.elementHandle();
  await expect.poll(async () => (await surface.boundingBox()).height).toBeGreaterThan(before.height + 50);
  expect((await surface.boundingBox()).x).toBe(before.x);
  await page.screenshot({ path: info.outputPath('expanded-timer.png') });
  await options.click();
  await expect(stopwatch).toHaveCount(0);
  await options.click();
  expect(await stopwatch.evaluate((node, saved) => node === saved, original)).toBe(true);
  const dock = page.locator('.dock-shell');
  expect((await dock.boundingBox()).y).toBeGreaterThan((await surface.boundingBox()).y + (await surface.boundingBox()).height);
  expect(await page.locator('.focus-options').evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
});

test('expanded timer settings fit short and narrow windows without clipping presets', async ({ page, request }, info) => {
  await boot(page, request, 'reduced');
  for (const [width, height] of [[890, 626], [390, 720], [320, 360]]) {
    await page.setViewportSize({ width, height });
    const options = page.getByRole('button', { name: 'Timer options' });
    await options.click();
    await expect(page.getByRole('button', { name: 'Stopwatch', exact: true })).toBeVisible();
    expect(await page.locator('.focus-options').evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    const volume = page.getByRole('slider', { name: 'Chime volume' });
    await volume.scrollIntoViewIfNeeded();
    await expect(volume).toBeVisible();
    const surface = await page.locator('.focus-card-surface').boundingBox();
    expect(surface.y + surface.height).toBeLessThan(height - 70);
    await page.screenshot({ path: info.outputPath(`expanded-timer-${width}x${height}.png`) });
    await options.click();
  }
});

test('dock expands the same control and its navigation remains reachable in compact windows', async ({ page, request }, info) => {
  await boot(page, request, 'reduced');
  const toggle = page.getByRole('button', { name: 'Collapse menu' });
  const original = await toggle.elementHandle();
  for (const [width, height] of [[1440, 900], [890, 626], [390, 720], [320, 360]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Collapse menu' }).click();
    const open = page.getByRole('button', { name: 'Open menu' });
    expect(await open.evaluate((node, saved) => node === saved, original)).toBe(true);
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toHaveCount(0);
    await open.click();
    const settings = page.getByRole('button', { name: 'Settings', exact: true });
    await settings.scrollIntoViewIfNeeded();
    await settings.click();
    await expect(page.locator('.app-drawer')).toBeVisible();
    await page.getByRole('button', { name: 'Close (Esc)', exact: true }).click();
    await expect(settings).toBeFocused();
    const bounds = await page.locator('.dock-surface').boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(height + 1);
    await page.screenshot({ path: info.outputPath(`dock-${width}x${height}.png`) });
  }
});

test('keyboard-opened panels stage their title focus, restore the opener, and never steal later focus', async ({ page, request }) => {
  await boot(page, request);
  const tasks = page.getByRole('button', { name: 'Tasks', exact: true });
  await tasks.focus(); await tasks.press('Enter');
  const title = page.locator('.app-drawer h2');
  await expect(title).toBeFocused();
  await page.getByRole('button', { name: 'Close (Esc)', exact: true }).click();
  await expect(tasks).toBeFocused();
  await tasks.click();
  await page.getByRole('button', { name: 'Start focusing', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeFocused();
  await expect.poll(() => page.locator('.app-drawer').evaluate(node => Math.abs(new DOMMatrix(getComputedStyle(node).transform).m41))).toBeLessThan(1);
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeFocused();
});

test('task feedback follows a successful add and selection, while failed adds retain the draft', async ({ page, request }) => {
  await boot(page, request);
  const hud = page.locator('.hud-tasks');
  const input = hud.getByPlaceholder('＋ New Task', { exact: true });
  const form = input.locator('..');
  await page.route('**/api/tasks', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Disk unavailable"}' }) : route.continue());
  await input.fill('Read one chapter'); await input.press('Enter');
  await expect(input).toHaveValue('Read one chapter');
  expect(await form.evaluate(node => node.getAnimations().length)).toBe(0);
  await page.unroute('**/api/tasks');
  await input.press('Enter');
  await expect.poll(() => form.evaluate(node => node.getAnimations().some(a => a.effect.getKeyframes().some(k => k.scale)))).toBe(true);
  const task = hud.getByRole('button', { name: 'Read one chapter', exact: true });
  await expect(task).toBeVisible();
  await task.click();
  await expect.poll(() => task.locator('..').evaluate(node => node.getAnimations().some(a => a.effect.getKeyframes().some(k => k.scale)))).toBe(true);
});

test('reduced motion removes blur, pulses, and staging; group creation retains its trigger', async ({ page, request }, info) => {
  await boot(page, request, 'reduced');
  const group = page.getByRole('button', { name: 'New group', exact: true });
  const trigger = await group.elementHandle();
  await group.click();
  const input = page.getByPlaceholder('Group name', { exact: true });
  await input.fill('Discard this group');
  await input.press('Escape');
  await expect(group).toBeFocused();
  expect(await group.evaluate((node, saved) => node === saved, trigger)).toBe(true);
  await expect(input).toHaveCount(0);
  await page.getByRole('button', { name: 'Start focusing', exact: true }).click();
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  // Colour feedback is intentionally retained; movement and blur are removed.
  expect(await pause.evaluate(node => node.getAnimations({ subtree: true }).flatMap(a => a.effect.getKeyframes())
    .some(frame => frame.scale || frame.transform || (frame.filter && frame.filter !== 'none')))).toBe(false);
  await expect(pause.locator('.state-icon-on')).toHaveCSS('filter', 'none');
  await expect(pause.locator('.state-icon-on')).toHaveCSS('transition-duration', '0s');
  await page.getByRole('button', { name: 'Tasks', exact: true }).click();
  await expect(page.locator('.ui-stage-content')).toHaveCSS('animation-name', 'none');
  await page.screenshot({ path: info.outputPath('staged-panel-reduced.png') });
});
