# Mochi GLB pilot handoff

Updated December 2, 2026

The live Loft trial was rolled back after review. SVG is the live character
renderer. The editable Blender model, GLB, and comparison frames remain in
the [workshop asset folder](../prototypes/furniture/assets/character-pilot/).
Use the workshop to soften the hair grooves, shoulders, and lighting before
considering another live trial.

[Archived live Loft comparison](model-review/characters-and-pets/mochi-live-loft.webp)

The live trial used still standing, seated and typing poses. It fitted the pelvis to
the cushion and solved the arms from the actual room keyboard targets. When
either arm could not reach, the model used the seated rest pose. The trial used
Mochi's SVG during pickup, walking, and graphics failures.
The seated model used the room's existing painter order. Sharing depth
with the furniture, matching the standing and seated proportions more closely,
and adding animation are the next visual refinements.

## Starting point

- Local `dev` was fast-forwarded to `origin/dev` at `9ea0b60`. At handoff,
  the pilot and catalog audit are uncommitted. Run `git status -sb` before
  editing. The pre-pull stash contains six superseded generated SVG preview
  files and their metadata. Use the regenerated working copies.
- [Workshop guide](../prototypes/furniture/src/characters/README.md) explains
  how to preview and export the [Blender source](../prototypes/furniture/assets/character-pilot/resident.blend)
  and [GLB](../prototypes/furniture/assets/character-pilot/resident.glb).
  Keep the editable source and exported model paired.
- The [review sheet](model-review/characters-and-pets/resident-3d-pilot.png)
  shows the front, back, and posed comparisons. Mochi has sculpted silver
  Curtains hair, a sweater, trousers, sneakers, and six pose clips. The SVG
  comparison omits Mochi’s jacket to match the pilot’s single clothing layer.
- Workshop typing uses a fixed chair, desk, and laptop. The live comparison
  targets the authored Loft computer instead.
- The catalog audit verified all 182 live isometric props have GLBs and added
  a coverage test. The wardrobe and pet rigs are outside that prop count.
  See [model scope](MODELS.md).

## Reference for a future trial

1. **Developer comparison in the Loft.** The pilot uses a single
   explicitly selected Mochi fixture and an SVG/GLB toggle. Keep the model
   load lazy. Use the existing SVG path for unsupported poses, unknown
   appearances, loading, and graphics failures. Treat the toggle as preview
   state and keep it out of saved room layouts and character profiles.
2. **Chair and keyboard alignment.** The baseline is the refreshed Loft preset.
   Read the effective resident placement and seat data from
   [IsoScene](../frontend/src/components/IsoScene.jsx) and the workstation
   targets from [workstations.js](../frontend/src/lib/workstations.js).
   Keep selection, names, and draw order with
   [IsoPlacedItem](../frontend/src/components/IsoPlacedItem.jsx).
   Fit the GLB hip anchor to the cushion and the wrists to the actual key
   targets. Check all four chair facings and use a resting pose when the
   keyboard is out of reach. Use the existing
   [workstation review](CHARACTER_WORKSTATION_REVIEW.md) as the baseline.
3. **Refine the gameplay poses.** The live captures compare typing from
   the same camera. Next, inspect how the chair and desk cover the shoes
   and knees from the other directions and compare transitions between
   still GLB poses and the SVG walking and carried poses.
4. **Measure the trial before expanding it.** Compare room startup and
   animation responsiveness on desktop and in widget mode. Measure one GLB
   resident first, then several in a controlled common-room test. Check
   reduced motion, hidden windows, room exit, and graphics failure. Avoid
   a PNG encode on each animation frame. Expand to one additional body
   shape and outfit only if the live comparison shows a clear visual gain
   and the rendering cost is acceptable.

## Verification and delivery

- Before rollback, the live pilot passed three Edge workstation scenarios, including
  pickup and return, simulated graphics loss, unchanged saved layouts, and
  all four chair directions. One offset fixture is reachable by the SVG but
  exceeds the GLB's arm lengths and correctly uses its seated rest pose.
  The packed Windows build matched its manifest and passed isolated startup.
- The exported asset passed four model tests and eight Edge workshop
  pose/view checks after the fast-forward. From `prototypes/furniture/`,
  run `node --test tests/character-pilot.test.mjs` and
  `npm.cmd run qa:character-pilot`. After changing the React comparison
  source, run `npm.cmd run characters:source` first.
- For live integration, add a focused browser regression using a disposable
  database. Check the existing
  [workstation scenario](../e2e/character-workstation.spec.mjs), capture the
  comparison, and run frontend tests, lint, and the production build.
- Runtime changes require a verified local Windows build and a frozen
  startup test using disposable data. The EXE and manifest are ignored local
  outputs. GitHub Actions publishes release assets after main checks pass.
  Follow the [repository guidance](../.agents/README.md) for packaging.
