import { expect, test } from '@playwright/test';
import { saveDecoration } from './decoration-helpers.mjs';

test.use({ actionTimeout: 10000 });
test.setTimeout(150000);
const firstRoom = { version: 2, w: 5, d: 5, lighting: 'golden', walls: 'low', wallColors: { left: '#aabbcc' }, placements: [
  { id: 'shelf', item: 'bookshelf', gx: 1, gy: 1, dimensions: { w: 2, d: 1 }, tint: '#7799aa', decor: { layout: 'plants' } },
  { id: 'pet', item: 'cat', gx: 3, gy: 3, name: 'Past name', growth: { ageMs: 0, startedAt: null } },
] };
const laterRoom = { version: 2, w: 8, d: 6, env: 'garden', placements: [
  { id: 'plant', item: 'monstera', gx: 1, gy: 1 },
  { id: 'pet', item: 'cat', gx: 5, gy: 4, name: 'Sprout', petForm: 'round', growth: { ageMs: 8 * 86400000, startedAt: null } },
] };
async function ready(page) {
  await expect(page.locator('[data-model-state="loading"]')).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator('[data-model-state="error"]')).toHaveCount(0);
}
async function setup(page, request, classic = false) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const registered = await request.post('/api/auth/register', { data: { username: `design${Date.now()}`, password: 'design-test-only' } });
  expect(registered.status()).toBe(201);
  const { token } = await registered.json(), headers = { Authorization: `Bearer ${token}` };
  await page.addInitScript(({ token, classic }) => {
    localStorage.setItem('tasknook.token', token); localStorage.setItem('tasknook.isoPreview', classic ? '0' : '1');
    localStorage.setItem('tasknook.cottageView', 'coast'); localStorage.setItem('tasknook.motion', 'reduced');
    localStorage.setItem('tasknook.music.on', '0'); localStorage.setItem('tasknook.autoResumeMusic', '0');
  }, { token, classic });
  const putRoom = async iso => expect((await request.put('/api/room', { headers, data: { placements: [], iso } })).ok()).toBe(true);
  await putRoom(firstRoom);
  await page.goto('/'); await ready(page);
  return { headers, putRoom, room: async () => (await (await request.get('/api/room', { headers })).json()),
    library: async () => (await (await request.get('/api/room/designs', { headers })).json()).designs };
}
async function openDesigns(page) {
  await page.getByRole('button', { name: 'Room', exact: true }).click();
  await page.locator('.app-drawer').getByRole('button', { name: 'Designs', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save current design', exact: true })).toBeVisible();
}
async function saveDesign(page, name) {
  await page.getByRole('textbox', { name: 'Design name', exact: true }).fill(name);
  await page.getByRole('button', { name: 'Save current design', exact: true }).click();
  await expect(page.getByRole('article', { name, exact: true })).toBeVisible();
}

test('named designs survive reload, preview without applying, and preserve live pet progress', async ({ page, request }, info) => {
  const { room, putRoom, library } = await setup(page, request);
  const failures = []; page.on('pageerror', error => failures.push(error.message));
  await openDesigns(page); await saveDesign(page, 'Warm library');
  const saved = (await library())[0], key = saved.id;
  expect(saved.snapshot.layout.iso.placements.find(p => p.id === 'shelf')).toMatchObject({ tint: '#7799aa', dimensions: { w: 2, d: 1 }, decor: { layout: 'plants' } });
  await putRoom(laterRoom); await page.reload(); await ready(page);
  await openDesigns(page);
  let card = page.getByRole('article', { name: 'Warm library', exact: true });
  await card.getByRole('button', { name: /^Warm library/ }).click();
  await expect(card.getByLabel('Saved room preview')).toBeVisible(); await ready(page);
  await page.screenshot({ path: info.outputPath('saved-design-library.png') });
  await card.getByRole('button', { name: 'Load design', exact: true }).click();
  await expect(page.locator('[data-placement-id="shelf"]')).toBeVisible();
  await expect(page.locator('[data-placement-id="plant"]')).toHaveCount(0);
  expect((await room()).iso.w).toBe(8);
  await page.getByRole('toolbar', { name: 'Decorate mode' }).getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Discard?', exact: true }).click();
  await expect(page.locator('[data-placement-id="plant"]')).toBeVisible();
  expect((await room()).iso.w).toBe(8);
  await card.getByRole('button', { name: 'Load design', exact: true }).click();
  await saveDecoration(page);
  const applied = (await room()).iso;
  expect(applied).toMatchObject({ w: 5, d: 5, lighting: 'golden', walls: 'low', wallColors: { left: '#aabbcc' } });
  expect(applied.placements.find(p => p.id === 'pet')).toMatchObject({ name: 'Sprout', petForm: 'round', growth: { ageMs: 8 * 86400000, startedAt: null } });
  expect((await library())[0]).toEqual(saved);
  await openDesigns(page);
  await card.getByRole('button', { name: 'Rename', exact: true }).click();
  await card.getByRole('textbox', { name: 'New design name' }).fill('Quiet library');
  await card.getByRole('button', { name: 'Rename', exact: true }).click();
  card = page.getByRole('article', { name: 'Quiet library', exact: true }); await expect(card).toBeVisible();
  expect((await library())[0].id).toBe(key);
  await putRoom(laterRoom); await page.reload(); await ready(page); await openDesigns(page);
  await card.getByRole('button', { name: 'Update with current room', exact: true }).click();
  await card.getByRole('button', { name: 'Overwrite design?', exact: true }).click();
  await expect.poll(async () => (await library())[0].snapshot.layout.iso.w).toBe(8);
  expect((await library())[0].id).toBe(key);
  await card.getByRole('button', { name: 'Delete', exact: true }).click();
  await card.getByRole('button', { name: 'Delete design?', exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.reload(); await ready(page); await openDesigns(page);
  await expect(page.getByText(/No saved designs yet/)).toBeVisible();
  expect((await room()).iso.w).toBe(8);
  expect(failures).toEqual([]);
});

test('classic designs are saved and cancelling a cross-view preview restores the classic room', async ({ page, request }) => {
  const { headers, library } = await setup(page, request, true);
  await openDesigns(page); await saveDesign(page, 'Seaside cottage');
  expect((await library())[0].snapshot).toMatchObject({ mode: 'classic', cottageView: 'coast' });
  const response = await request.post('/api/room/designs', { headers, data: { name: 'Winter room', snapshot: {
    version: 1, mode: 'iso', layout: { placements: [], iso: { version: 2, w: 3, d: 3, placements: [] } },
  } } });
  expect(response.status()).toBe(201);
  await page.reload(); await ready(page); await openDesigns(page);
  await page.getByRole('article', { name: 'Winter room', exact: true }).getByRole('button', { name: 'Load design', exact: true }).click();
  await expect(page.getByLabel('Isometric room scene', { exact: true })).toBeVisible();
  await page.getByRole('toolbar', { name: 'Decorate mode' }).getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Discard?', exact: true }).click();
  await expect(page.getByLabel('Classic cottage scene', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('tasknook.isoPreview'))).toBe('0');
  expect((await library()).map(d => d.name)).toEqual(['Seaside cottage', 'Winter room']);
});

test('failed library writes keep the name for retry and the expanded menu fits compact windows', async ({ page, request }, info) => {
  const { library } = await setup(page, request);
  await openDesigns(page);
  await page.route('**/api/room/designs', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Disk unavailable"}' }) : route.continue());
  await page.getByRole('textbox', { name: 'Design name', exact: true }).fill('Night reading');
  await page.getByRole('button', { name: 'Save current design', exact: true }).click();
  await expect(page.getByText('Disk unavailable', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Design name', exact: true })).toHaveValue('Night reading');
  expect(await library()).toEqual([]);
  await page.unroute('**/api/room/designs');
  await page.getByRole('button', { name: 'Save current design', exact: true }).click();
  const card = page.getByRole('article', { name: 'Night reading', exact: true }); await expect(card).toBeVisible();
  for (const [width, height] of [[890, 626], [390, 720], [320, 360]]) {
    await page.setViewportSize({ width, height });
    await card.getByRole('button', { name: 'Rename', exact: true }).click();
    await card.getByRole('textbox', { name: 'New design name' }).fill('A long cozy reading room design');
    await card.getByRole('button', { name: 'Rename', exact: true }).click();
    const renamed = page.getByRole('article', { name: 'A long cozy reading room design', exact: true }); await expect(renamed).toBeVisible();
    await renamed.getByRole('button', { name: 'Load design', exact: true }).click({ trial: true });
    const bounds = await page.locator('.app-drawer').evaluate(node => ({ scroll: node.scrollWidth, width: node.clientWidth }));
    expect(bounds.scroll).toBeLessThanOrEqual(bounds.width + 1);
    await page.screenshot({ path: info.outputPath(`design-library-${width}x${height}.png`) });
    await renamed.getByRole('button', { name: 'Rename', exact: true }).click();
    await renamed.getByRole('textbox', { name: 'New design name' }).fill('Night reading');
    await renamed.getByRole('button', { name: 'Rename', exact: true }).click();
    await expect(card).toBeVisible();
  }
});

test('loading over a changed room requires confirmation and is undoable within the draft', async ({ page, request }) => {
  await setup(page, request); await openDesigns(page); await saveDesign(page, 'Original');
  await page.getByRole('button', { name: 'Decorate the room', exact: true }).click();
  await page.getByRole('button', { name: 'Close (Esc)', exact: true }).click();
  const piece = page.locator('[data-placement-id="shelf"]'); await piece.focus(); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Colours', exact: true }).click();
  await page.getByRole('textbox', { name: 'Finish colour hex' }).fill('#aa8899');
  const model = piece.locator('[data-catalog-model]').first(); await expect(model).toHaveAttribute('data-model-color', '#aa8899');
  await openDesigns(page);
  const card = page.getByRole('article', { name: 'Original', exact: true });
  await card.getByRole('button', { name: 'Load design', exact: true }).click();
  await expect(model).toHaveAttribute('data-model-color', '#aa8899');
  await card.getByRole('button', { name: 'Replace current draft?', exact: true }).click();
  await expect(model).toHaveAttribute('data-model-color', '#7799aa');
  await page.getByRole('button', { name: 'Close (Esc)', exact: true }).click();
  await page.getByRole('button', { name: 'Undo room edit', exact: true }).click();
  await expect(model).toHaveAttribute('data-model-color', '#aa8899');
});
