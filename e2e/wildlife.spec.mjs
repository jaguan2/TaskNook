import { expect, test } from "@playwright/test";
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from '../frontend/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { Vector3 } from '../frontend/node_modules/three/build/three.module.js';
import { project } from '../frontend/src/lib/iso.js';

// The SVG pond is a loading fallback. Check routes against the water in the
// shipped GLB, so finishing a model render cannot remove the test's boundary.
async function pondWaterPath() {
  const assets = new URL('../prototypes/furniture/assets/', import.meta.url);
  const { models } = JSON.parse(await readFile(new URL('manifest.json', assets), 'utf8'));
  const bytes = await readFile(new URL('pond.glb', assets));
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  scene.updateMatrixWorld(true);
  const water = scene.getObjectByName('contained-water-volume');
  const { position, normal } = water.geometry.attributes, index = water.geometry.index;
  const paths = [];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const vertices = [0, 1, 2].map(j => index ? index.getX(i + j) : i + j);
    if (!vertices.every(v => normal.getY(v) > .9)) continue;
    const points = vertices.map(v => {
      const p = new Vector3().fromBufferAttribute(position, v).applyMatrix4(water.matrixWorld);
      return project(p.x + models.pond.width / 2, p.z + models.pond.depth / 2);
    });
    paths.push(`M${points.map(p => `${p.x},${p.y}`).join(' L')} Z`);
  }
  expect(paths.length).toBeGreaterThan(0);
  return paths.join(' ');
}

test("Willow ducks follow water and shore routes and leave home data intact", async ({ page, request }) => {
  const registered = await request.post("/api/auth/register", {
    data: { username: `ducks${Date.now()}`, password: "ducks-test-only" },
  });
  expect(registered.status()).toBe(201);
  const { token } = await registered.json();
  const headers = { Authorization: `Bearer ${token}` };
  await page.addInitScript(value => {
    localStorage.setItem("tasknook.token", value);
    localStorage.setItem("tasknook.motion", "full");
  }, token);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Friends", exact: true }).click();
  await page.getByRole("button", { name: "Places", exact: true }).click();
  await page.getByRole("button", { name: /Willow Pond/ }).click();
  const scene = page.locator('[data-common-room="willow-pond"]');
  await expect(scene).toBeVisible();
  await expect(scene.locator('[data-wildlife-route]')).toHaveCount(2);
  const homeBefore = await (await request.get("/api/room", { headers })).json();
  await expect(scene.locator('[data-common-prop="pond"] [data-model-state="ready"]')).toHaveCount(1);
  const waterPath = await pondWaterPath();
  const samples = await scene.evaluate((root, waterPath) => {
    const pond = root.querySelector('[data-common-prop="pond"]');
    const water = new Path2D(waterPath), context = document.createElement('canvas').getContext('2d');
    const routes = [...root.querySelectorAll('[data-wildlife-id]')];
    return routes.map(duck => {
      const route = duck.querySelector('[data-wildlife-route]');
      const animations = duck.getAnimations({ subtree: true }).filter(a => a.animationName?.includes('wildlife-'));
      animations.forEach(a => a.pause());
      const duration = animations[0].effect.getTiming().duration;
      const points = [];
      for (let step = 0; step < 100; step++) {
        animations.forEach(a => { a.currentTime = duration * step / 100; });
        const swimming = Number(getComputedStyle(duck.querySelector('[data-wildlife-water]')).opacity) > .5;
        const screen = new DOMPoint(0, 0).matrixTransform(route.getScreenCTM());
        const local = screen.matrixTransform(pond.getScreenCTM().inverse());
        points.push({ swimming, inWater: context.isPointInPath(water, local.x, local.y) });
      }
      animations.forEach(a => { a.currentTime = 0; a.play(); });
      return { id: duck.dataset.wildlifeId, points };
    });
  }, waterPath);
  for (const duck of samples) {
    expect(duck.points.filter(p => p.swimming && !p.inWater), duck.id).toEqual([]);
    if (duck.id === "willow-mallard") expect(duck.points.every(p => p.swimming)).toBe(true);
    else expect(duck.points.some(p => !p.swimming && !p.inWater)).toBe(true);
  }
  // In-app motion settings take effect on these same browser animations.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Reduced", exact: true }).click();
  await expect.poll(() => scene.locator('[data-wildlife-route]').evaluateAll(nodes =>
    nodes.every(node => getComputedStyle(node).animationName === "none"))).toBe(true);
  expect(await (await request.get("/api/room", { headers })).json()).toEqual(homeBefore);
  expect(errors).toEqual([]);
});
