import { expect } from '@playwright/test';

/** Explicit per-item checkpoint: a blocked preview must be resolved by the test. */
export async function placeItem(page) {
  const controls = page.getByRole('toolbar', { name: 'Item placement' });
  if (!await controls.isVisible()) return;
  await controls.getByRole('button', { name: 'Place item', exact: true }).click();
  await expect(controls).toHaveCount(0);
}

/** Explicit persistence checkpoint for scenarios that continue editing after
 * inspecting a saved result. Ordinary draft reads never trigger a save. */
export async function saveDecoration(page, continueEditing = false) {
  const toolbar = page.getByRole('toolbar', { name: 'Decorate mode' });
  if (!await toolbar.isVisible()) return;
  const closeDrawer = page.getByRole('button', { name: 'Close (Esc)', exact: true });
  // A prior selection can already have dismissed the animated catalogue.
  // Wait for it to settle open or finish closing before deciding to close it.
  await expect.poll(() => page.locator('.app-drawer').evaluateAll(nodes =>
    nodes.every(node => getComputedStyle(node).opacity === '1'))).toBe(true);
  if (await closeDrawer.isVisible()) {
    await closeDrawer.click();
    await expect(page.locator('.app-drawer')).toHaveCount(0);
  }
  await placeItem(page);
  const selection = continueEditing ? await page.evaluate(() => ({
    iso: document.querySelector('[data-rotate-item]')?.getAttribute('data-rotate-item'),
    classic: document.querySelector('[data-cottage-placement]:has(> rect[stroke-dasharray])')?.getAttribute('data-cottage-placement'),
    tool: document.querySelector('[data-item-inspector] [aria-pressed="true"]')?.textContent,
    hidden: !document.querySelector('[data-item-inspector]'),
  })) : null;
  await toolbar.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(toolbar).toHaveCount(0);
  if (!continueEditing) return;
  await page.getByRole('button', { name: 'Room', exact: true }).click();
  await page.getByRole('button', { name: /Decorate the room/ }).click();
  await page.getByRole('button', { name: 'Close (Esc)', exact: true }).click();
  await expect(page.locator('.app-drawer')).toHaveCount(0);
  // Saving exits and clears selection. Continue a longer scenario by selecting
  // its piece and tool again through the same keyboard controls a user uses.
  if (selection.iso) {
    const piece = page.locator(`[data-placement-id="${selection.iso}"]`);
    await piece.focus(); await page.keyboard.press('Enter');
    const tool = selection.hidden ? 'Move' : selection.tool;
    if (tool && tool !== 'Move') await page.getByRole('button', { name: tool, exact: true }).click();
    else if (selection.hidden) await page.getByRole('button', { name: 'Move', exact: true }).click();
  } else if (selection.classic) {
    await page.locator(`[data-cottage-placement="${selection.classic}"]`).focus();
    await page.keyboard.press('Enter');
  }
}
