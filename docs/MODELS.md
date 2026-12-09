> Current rendering scope: the isometric game uses 182 authored GLB props; the character/pet rigs, separate classic 2D cottage and graphics-failure fallback remain SVG. The [classic remodel](CLASSIC_ROOM_REMODEL.md) documents its 37-item catalog and seven presets. Grid, seating, surface and palette contracts below still apply. SVG furniture construction examples describe the retained fallback. Start with [room integration](ROOM_MODEL_INTEGRATION.md), [code ownership](CODEBASE_GUIDE.md) and [current catalog sheets](model-review/catalog-3d/README.md). Supplied inspiration is indexed in [artwork references](ART_REVIEW.md).

The catalog audit on November 26, 2026 matched all 187 isometric catalog IDs
to verified workshop exports. The live renderer loads 182 GLB props. The
other five IDs are characters and pets, which use their poseable SVG rigs.
Wardrobe choices use the authored character artwork in
`frontend/src/components/character/`, with saved choices defined in
`frontend/src/lib/profile.js`. SQLite stores room placements and character
choices. Catalog definitions and render assets ship with the app.

# TaskNook model spec

Isometric game furniture and props now render from standalone GLBs; see
[the live integration contract](ROOM_MODEL_INTEGRATION.md). The grid, heights,
materials, contact and silhouette rules below still apply. Ground GLBs keep all four saved directions; see [the direction contract and layout audit](ROOM_LAYOUT_DIRECTIONS.md). `ISO_SPRITES`
continues to own customized actors and the earlier furniture drawings used
for explicit loading/error fallback and historical comparisons.

`docs/DESIGN.md` is the authority on
the app's *visual* decisions (composition, motion, colour, chrome); this file
is the authority on the *models* — the `ISO_SPRITES` registry in
`frontend/src/components/IsoItems.jsx`, its focused `Iso*Items` family modules
(including seating/beds, café, plants, rugs, outdoors, lighting and seasonal sets),
and the character package in
`frontend/src/components/character/` (body rig, hair and garment REGISTRIES,
pose assembly — split out because the character is the fastest-growing
artwork, and a style there is one self-contained registry entry rather than
switch cases).

These are rules, not preferences. Most were paid for: every "learned from"
note below is a sprite that shipped wrong and had to be redrawn.

---

## 1. The five silhouette rules

The conventions cozy isometric games converge on (Animal Crossing, Stardew
Valley, Unpacking, Cozy Grove). A new sprite passes all five or it isn't done.

1. **Silhouette first.** The outline alone must name the object at ~30px. A
   pumpkin is ribs-and-a-stem; a rake is a pole and a fan; a toaster is a box
   with toast sticking out of it.
2. **Two or three tones per material.** Never a gradient ramp. `TintedBox`
   enforces this for boxes; round items do it by hand.
3. **One hero colour per object**, everything else neutral — otherwise a
   shelf of them turns into confetti. Neutrals are WARM, never pure grey.
4. **Detail as a few large shapes.** Fine texture disappears at room scale and
   costs nodes for nothing.
5. **Chunky proportions.** Oversize the readable part — a kettle's spout, a
   mug's handle — rather than staying to scale.

**Visible contact is part of the silhouette.** Contents overlap the near rim of
their container; stems enter soil; articulated parts end in a joint; uprights
terminate in a rail, socket or planted foot. Merely making coordinates touch is
not enough when paint order or low contrast hides the connection at room scale.
Use broad occlusion and one readable support shape instead of adding a shadow
that implies contact without constructing it.

**Learned from:** a leaf pile whose leaves stood on end read as a *campfire*
(fix: low, wide, leaves lying down). A kettle whose spout and handle were thin
strokes leaving the shoulders read as *horns* (fix: cone spout one side, bail
handle over the top). A toaster that was a white box with a dot read as a
*bread bin* (fix: two slices poking out). All three passed every automated
check; only looking caught them.

The same review caught fruit painted wholly above its bowl, loose flower stems,
an almost invisible desk-lamp arm, a hanging plant whose pot was lost behind its
foliage and railing balusters without a receiving lower rail. Each model was
technically inside its footprint; only containment, value and paint-order review
made the physical error obvious.

---

## 2. Geometry

| Constant | Value | Meaning |
|---|---|---|
| `TILE_W` | 48 | floor diamond width |
| `TILE_H` | 24 | floor diamond height (2:1 dimetric) |
| `WALL_H` | 118 | wall height in screen px |
| `SKEW` | 26.565° | `atan(TILE_H / TILE_W)` — the wall plane's skew |

- **One tile along a wall is `TILE_W / 2` = 24px.** A wall item with
  `foot: [1.4, 0.3]` is 1.4 tiles wide, so its artwork is ~33px across.
- Every sprite is drawn for **a footprint anchored at grid (0,0)**. The scene
  places it with `translate(project(gx, gy))`, which works because the
  projection is linear — never bake a position into a sprite.
- Broad water follows that footprint too. Pools use projected basin, coping
  and inset-water polygons; natural ponds build their irregular shoreline
  from grid-space points. Do not substitute a screen-space ellipse: its wide
  sides can cross the platform even when placement validation says the item
  fits. The moving water surface is clipped to the declared footprint as a
  final containment guard.
- `project`/`unproject` are exact inverses. That is what makes grid-dragging
  work; don't add rounding to either.

### Height reference

Heights are screen px, measured from the floor. Match these when adding a
piece so a new item sits correctly beside the existing ones.

| Class | px | Examples |
|---|---|---|
| On a table | 9–20 | pie 9, kettle 15, mug 16, microwave 18, laptop 20 |
| Seat height | 12–26 | log 12, cushion 13, bench 16, chair 17, desk chair 21, haybale 26 |
| Low furniture | 19–32 | coffeetable 19*, cafetable 21*, sidetable 28 |
| Table / worktop | 26–40 | diningtable 26.5*, counter 29.5*, desk 30*, oven 40* |
| Tall furniture | 76–96 | coatrack 76, floorlamp 84, wardrobe 92, bookshelf 96 |
| Full height | 104–118 | archway 104, pillar 118, pendant 118 |

\* these are `surface` values (where things stacked on it rest), not `hitH`.

### Soft furniture and constructed detail

`SoftBox` projects a rounded footprint using the same grid and extrusion as
`TintedBox`. Use it for cushions, mattresses and upholstery; solid timber
stays on `TintedBox`. Fabric needs its own readable construction: a raised
cushion edge, a gathered fold or a throw that crosses the top and side planes.
Do not replace these with a dense grid of decorative seams.

`PaddedPanel` draws upright upholstery with a bowed crown, rounded lower
corners and an offset shell; the desk chair adds a shallow waist. Armchairs
and sofas use one grid-bounded hull with actual back/arm thickness. Their
34px back meets low, setback arms; the seat cushions extend ahead of the arm
ends. The joined shell keeps the rear crown clear without raised tabs.
Keep timber structure separate: upholstered seats expose their frame below
the cushions, and the garden bench
uses individual seat/back slats over an open frame. `ISO_ITEMS` owns seat height;
any physical height revision must update model contacts, fallback and occupant
placement together. Footprints and front/rear facing rules stay unchanged.

Chair frames leave negative space below their bowed, upholstered back rails.
Bookshelves use a continuous dark recess behind the rails and varied books,
ceramics and baskets. Keep contents warm and muted so the selected furniture
tint still dominates. Material review fixtures cover light, dark and sage
paint, including front and rear chair/sofa views.

The ladder shelf has projected boards with decreasing depth along leaning
side rails; its contents rest at the boards' actual top heights. Stacked crates
use separate slats and corner battens, with a boarded lower lid supporting
the open upper crate. The laundry basket uses tapered wicker, an inset bound
rim and a single draped cloth. These preserve their original placement bounds.
`IsoStorageItems.jsx` owns those three models. `IsoStudyItems.jsx` owns the
book trolley and open journal: the trolley's books are fixed lower-shelf art,
while its clear upper tray is a normal catalog surface at 32 px. The journal
uses ordinary tabletop stacking; neither piece needs special scene behavior.

### Seating catalog expansion — November 14

The spindle, folding and open-frame lounge chairs are standalone GLBs with
matching SVG fallback silhouettes. Seats are 17px, 16px and 18px respectively.
Sofas now sit at 17px with a 34px back, a shallow deck and setback arms; closed
armchairs use an 18px cushion with the same lighter construction. Footprints and
four-direction facing remain stable, including saved/resized sofas. The
[seating revision](SEATING_REFRESH.md) records source owners, contact checks and
current room/catalog captures.

### Persona proportions

The [workstation/rear-hair review](CHARACTER_WORKSTATION_REVIEW.md) centres
office-chair sitters on the real cushion, bounds keyboard arm reach, and gives
every hairstyle authored rear artwork with restrained clump/flow texture.
Saved furniture coordinates stay intact; unreachable keyboards use rest poses.

The front face keeps the existing crown size for hair and hats, but its
cheeks now flow through one continuous curve into a softly rounded chin.
Straight cheek-to-chin facets made the tiny face look triangular; a perfect
circle remains too flat, so the lower curve narrows gently without corners.
Small ears and rounded dot eyes share the same head anchors as the glasses.
Each open eye is one uninterrupted dark oval; even a pinprick catchlight
competed with the rims at room scale, while the earlier sclera, pupil, lid and
brow stack was busier still. Glasses keep small, low-contrast lens rims—round,
softly square, or low-set circular readers—with one short bridge centred over
the nose. Temple arms and open half-moon strokes remain omitted because they
read as stray lines across the tiny face.
The face stores a mirrored eye half-spacing (`eyeX`, 2.8–3.6) and vertical
anchor (`eyeY`, 1.7–2.35). A single positive spacing value moves the eyes
apart symmetrically, so customization cannot create crossed eyes. The wider
3.3 default replaces the pinched old ±2.9 anchors. Open eyes accept only the
curated dark `EYE_COLORS`; closed happy/sleepy lids stay fixed ink but follow
the same placement. Front glasses follow both anchors, while the profile eye
and lens follow vertical position only.
The profile uses one
complete skull-and-jaw outline with the same rounded lower-face rhythm; never
leave a round skull underneath a separate nose strip. A short visible neck
separates chin and collar in both poses. Cheek colour is
drawn once, by `Face`; the assembly must not add another blush layer.

The neckline is fitted to the top: shirt, tie and blouse have two collar
leaves; knitwear uses a narrow curved band. `Neckline` in `garments.jsx`
replaces the large assembly-level ellipse that covered the visible neck and
the blazer opening. Its profile and rear treatments share the same seam.
Rest, mug and carried hands keep their existing pose anchors, with a smaller
tapered palm and thumb instead of a large round mass. Focused workstation
hands use the keyboard contacts described below. These retain the seated rig.

Idle seated front-facing residents rest their hands toward the lap. Their
saved `seatPose` supplies one of three authored lower-body silhouettes:
Relaxed keeps both feet under the knees, Ankles crossed converges the shins at
the floor, and Cross-legged folds both legs up under the lap. Explicit soft
ground (rugs and blankets) overrides the saved choice with Cross-legged;
its seat height is the resident's hip lift, not the textile's thickness, so
the folded shoes actually meet the floor. Chair height and facing remain
furniture contracts. `softSeat: true` is deliberate catalog metadata; generic
flat layers such as pools, ponds, snow angels, pet beds and door mats are not
human seats. The pose artwork lives in `character/seated.jsx`, not in
the standing/profile body module.

Tall boot shafts follow the actual seated calf angle independently of the
foot's small turn. Standing boot geometry keeps its normal alignment. Crossed
poses leave enough space between the soles for both feet to remain readable;
rotating a whole boot to fit the shin would tilt the foot off its floor contact.
The wardrobe review probes the actual filled cuff/shaft geometry at two calf
points for both legs, across seat heights, body sizes, pants and facings.

The lap pose is disabled while typing, holding a break mug, moving, being carried,
or facing away. Arm stretch and eye-rub gestures stand down together with
the head's matching eye-rub while hands rest in the lap; props keep their
original hand anchors. Check both short sleeves and coats at body extremes.

Seated skirts use one continuous lap panel over the bare legs, not separate
cloth strokes on each thigh (which read as shorts). Keep skirt, pleated skirt
and maxi hems distinct; the maxi follows the seat-adjusted ankle height so
it stays long without covering the shoes. Review these on both low and high
seats, in light and dark colours, and inside a furnished room. The opt-in
art-sheet fixtures include these combinations.

Seated trousers retain the same material cues as standing trousers: rolled
hems and ochre stitching for denim, a pressed crease for dress trousers,
and an elastic cuff for joggers. Bare shins draw behind the shorts' thighs
so the shin's round cap cannot erase the cloth hem. Review every bottom
seated as well as standing; the distinct-artwork test covers both poses.

Beds keep the same complete customized resident for the lying pose, then
repaint the bed's own duvet above the sleeper. That foreground layer is what
makes the character look tucked in without introducing a second generic body
or blanket model; hair, skin, body sliders and clothing remain the real saved
look. The sleeper and cover both follow the bed's grid orientation. Other
lie-on furniture follows its own long axis and recline height without borrowing the bed duvet. Lying figures paint above their support; the bed's near headboard and duvet remain foreground covers.

The people are not furniture and get their own numbers, in **`lib/body.js`**
— the single home of the body's constants, half-widths, limb thicknesses and
torso curve (the sprite, the panel previews and the node-env geometry tests
all read that one copy). **The figure uses the compact miniature proportions
of the Virtual Cottage 2 references**: about 58px tall at **~3.7 heads** by
default, with a 26–32px leg range. The mechanism is `HEAD_SCALE` (1.07):
`HEAD_R` 7.3 stays the DRAWING radius every hair/hat/glasses/face asset is
authored against, and the assembly scales the finished head unit about its
own centre — one number retunes the whole wardrobe. Layout code (neck
seams, height guards, shoulder ratios) must use `HEAD_R_EFF`, the radius
the head actually occupies; new head-adjacent art keeps authoring at 7.3. An
earlier 0.75 scale made the character's most expressive silhouette disappear
beside the furniture; the supplied rear and seated references made that
mismatch especially clear. The 2026-08 rebuild still prevents the original
squat read: it separated leg and torso axes and drew the standing legs as
GARMENTS — tapered trousers with a cuff band ending in deliberately chunky
shoes. The reference comparison then exposed the opposite drift: 31px legs
made the otherwise compact figure feel long below the waist. The current
29px default keeps about 43% visible leg; old saved values above the new 32px
ceiling clamp to the tall end of the new range.

Body width and height are **user-tunable** (Profile panel sliders, stored on
the character). `WIDTH_RANGE`/`HEIGHT_RANGE` in `lib/body.js` are
guard-derived, not taste — tests pin each endpoint against the compact
shoulder band, the ≤1.6×-head chunky ceiling, the hem-covers-stance rule and the
≥40% default-torso leg share, so widening a range without re-deriving it
fails CI. Limb
thickness scales gently with width (a wide torso on stick legs reads as
parts pasted together). `Resident` must pass the resulting `armW` into every
front, profile and seated arm; a hard-coded sleeve silently erases the model
difference. Stored `build` keys survive as the width's default,
so pre-slider saves keep their silhouette.

The editor also offers **complete starting looks** from
`lib/characterPresets.js`. A preset is a full validated character snapshot,
not a mode or a second model format: applying one clears every prior hat,
pattern, scarf and slider while `characterFromPreset` restores the user's
current skin tone, eye color and eye placement. Those are identity, never the
outfit. The normal
Body/Face/Hair/Outfit/Extras tabs edit it immediately. Keep presets complete (`Object.keys(DEFAULT_CHARACTER)`),
draw their cards with the real `Resident`, and never gate wardrobe pieces by
the preset's named model. The names describe the starting silhouette; any
body can wear any garment afterward.

The 2026-08-19 **slimming retune** (owner: "they look like blobs", "make the
two models more different"): every build's base half-width came down ~0.6px
(the old average torso was 19.2 wide × 17 tall — nearly square, and no
shading rescues a square), both waists pinched (masc −1.0 so the male body
is a V rather than a slab; fem −3.2), limb bases came down ~0.2, and `limb`
became a MODEL axis too — fem's arms and legs run 0.6px finer than masc's,
because a sub-half-pixel model delta is invisible at 57px. Old saves with
widths above the new 8.4 ceiling clamp down on load: that is the retune
applied, not data loss.

The 2026-10 compact-human passes finished that retune in the rendered sprite.
Standing and seated sleeves consume model/build-specific `armW`; arms use one
soft side shadow with no elbow mark, their bow is restrained, and hands taper
to a smaller mitten. The torso gradient and lower shade band were removed;
one broad side shadow now models the clothing, while the head's sphere wash is
reduced and separate skin glints are gone. The far arm uses its depth wash
instead of stacking it with the near arm's side shadow. The shoulder floor is
6.45px beneath an effective 7.81px head radius:
the rounded head can overhang the body as it does in the reference instead of
forcing every chest to match the skull. The masc/fem waist-to-hem contrast
remains, but the fem hem no longer makes a pronounced triangle. Eyes, blush,
nose and mouth were reduced together; blush is now a faint supporting cue
rather than the face's strongest feature. Clothed pants keep
one quieter side shade plus their silhouette-defining crease, stitch, cuff or
pocket; generic knee patches are reserved for bare legs, and cargo uses a
single pocket without an extra cuff or bright flap. Puffer and coat bulk
remains additive, but the puffer uses one quilt seam rather than a stripe stack.
The maxi uses one broad fold, curly hair gets one shadow curl plus one glint,
and smooth wigs cap their crown sheen at two marks. These are detail budgets,
not missing polish: the resident must read first at room scale.

**Learned from:** the first figure was a 15.6px head over a 15px leg — a third
of its height was skull, which is toddler proportion, and no amount of shading
fixed it ("blocky and lifeless", user). Three things carried the redraw, in
order of effect: **legs to 22px** (the single biggest change), a **neck and a
collar** so the head stops sitting directly on the shoulders, and a **tapered
torso** — shoulders proud, waist drawn in — because a constant-width rect
reads as a pill whatever colour it is.

Two rules that come out of it:

- **The figure obeys the light like everything else.** It was the one object
  in the room with a single flat tone while every `TintedBox` neighbour had
  three: light catch across the shoulders, flat shade on the lower body.
- **Depth colours separate near from far.** Two limbs in one colour read as
  one block, so the far limb is always a darker pair. FIXED materials (the
  shoes) may keep a hand-tuned FAR constant; a USER-COLOURABLE material must
  DERIVE its far hue (`farColor` in `lib/body.js` — the trousers pair this
  way), because a fixed darker hue only matches the one colour it was tuned
  against. Arms use one soft side shadow; a second white edge made them look
  glossy and more detailed than the surrounding room art.
- **Limbs use articulated paths, not anatomical joint marks.** The elbow and
  knee remain useful anchors for poses, but the arm is a smooth tube with no
  visible elbow seam or crease. Rest poses are Sims-soft: the elbow bows only
  slightly out and returns to the hand, while the knee sits a hair off the
  hip-ankle line. **Each limb is ONE CONTINUOUS POLYLINE bent at the
  joint, washed ONCE** — never per-segment capsules with per-segment washes:
  where round caps overlap, translucent layers double into lens-shaped blobs
  and the limb reads as sausage links (v2 shipped exactly that; the owner's
  in-app screenshot caught it). Each limb stays ONE `<g>` so the
  walk/gesture wrappers rotate it whole. Carrying instead shares explicit
  hip/knee/ankle anchors, with one whole-body sway and no leg rotation about
  drawing bounds; see [pickup fit](CHARACTER_MOTION_FIT.md). A short sleeve ends AT the
  elbow, which is what makes bare forearms read. **Parts NEST, and one light
  runs through them** (owner: "it should look like one cohesive piece"): a
  limb's root is buried INSIDE the part it hangs from — the shoulder starts
  within the torso outline, the hip under the hem — with a faint occlusion
  crease where they meet, and every limb carries the same quiet side shade.
  A capsule started beside the torso leaves a
  step at the armpit and reads as a part from a different kit. Hair
  masses carry the same three-tone treatment as every box (`volumeFor` in
  `character/hair.jsx`): lit upper curve, shadowed underside — one flat
  colour is a decal whatever its outline.

**Hair is built with the WIG METHOD** (researched 2026-08-16; the previous
cap-plus-temple-tabs construction was the textbook amateur tell — assembled
pieces instead of one mass). A style is one `HAIR_REGISTRY` entry
(`character/hair.jsx`) drawn with the kit: **one inflated closed silhouette**
(`wigPath` — a dome hugging the skull low and growing toward the crown,
carved into 3–6 VARIED round teeth; even teeth read as a comb; a
negative-depth tooth carves the curtains' parting notch), **back masses in
the SHADOW TONE** (`farColor` — the cheapest depth move there is), and an
interior budget of at most three marks (the `brow` shadow, one crown `shine`,
the odd anchored line). Same-tone shapes may compose freely — a seam only
exists where tones meet. The kit THROWS if a style's clumps don't close its
own outline. Layers: `front` (over the head, inside the gesture wrappers),
`length` (behind the torso), `back` (replaces everything when the figure
turns away — see the `away` prop). Garments mirror the scheme in
`GARMENT_REGISTRY`: outer layers draw a `shell` BIGGER than the body with an
under-shadow at the hem (`OUTER_BULK`), a `collar` slot renders after the
body's own neck, and a `back` slot serves the turned-away view (the hoodie's
hood hangs down it). Registry keys are pinned against the catalog both ways.

The October 26 silhouette pass gives **short, bob and long** authored curves
instead of the repeated dome/tooth outline: a dominant fringe sweep, unequal
curl-under ends and tapered highlights. Keep their front, profile and rear
outlines coherent. The closed-mass and restrained tonal rules still apply;
the kit is a starting tool rather than a required silhouette for every cut.
Long falls remain behind the torso; a broad coat can naturally occlude most
of them from the front. Do not widen all hair into a cape to avoid that.

**Learned from:** every style once put its length in `HairFront`, which paints
after the head. Side pieces ran to `headY + 9…13` against a 7.3px head radius —
past the chin — so all six hairstyles closed around the face and read as a hood
or a headscarf rather than hair ("the hair sometimes shows up in front", user).
Three follow-on traps, each found by rendering the set rather than one sprite:

- **Length must clear the SHOULDER, not the head.** At ±11.4 against a masc
  shoulder of up to 12.6 the torso swallowed everything below the jaw and long
  hair rendered as a bob.
- **Anything centred behind the head is invisible.** The first ponytail sat at
  x ≈ −4.4…+1.0, behind both the head and the torso, and showed as a 2px nub.
  A tail hangs to one side; braids clear the skull at ±6.6.
- **Put length behind the body, not on it.** In the head group it lay across
  the chest as a bib.

**Headgear is authored against the head unit, not the final screen size.** Keep
all coordinates in the unscaled `HEAD_R` 7.3 space; the assembly's `HEAD_SCALE`
then carries hats and headphones with the face, hair, and glasses in every pose.
Close-fitting hats should follow the crown with a lower, slightly asymmetric
silhouette instead of adding another full sphere around it. Hats may replace
the crown layer while preserving the hairstyle's length behind the body;
headphones set `coversHair: false`, hug the crown, and stop their cups above the
jaw so the selected hair still reads.

Covered profile/rear hair uses a shared skull-and-fall clip in `HairUnderHat`:
the crown fits inside `HEAD_R`, while the nape and length remain free below
the band. Rendering no hair at all left a bald patch under rear hats and
removed the bob in profile. The skull-shaped upper mask also supports high
beret rims without a bare horizontal strip. Complete rear falls suppress
their separate behind-body length whether or not a hat is worn.

Direction belongs in the registry entry when the object materially changes:
`Hat` accepts the resident view and selects a `side` renderer when present. The
cap therefore uses a centred shallow front visor and a directional profile
bill; headphones use two compact cups in front and one in profile. Symmetrical
hats continue to share one renderer. Do not bake a side-facing bill into the
default/front drawing or patch seated/preset previews independently—they use
the same registry art. The art-sheet fixtures exercise every hat front, side,
and seated; geometry tests pin the cap views and headphone cup count/height.

**Two bodies, silhouette only.** `MODEL_SHAPE` gives `masc` broad shoulders
dropping nearly straight and `fem` narrow shoulders, a drawn-in waist and a hem
that flares back out; the sides are ONE quadratic through the waist, because a
straight taper can only narrow. It constrains nothing else — every hairstyle,
outfit and expression works on both.

**Learned from:** the first deltas were ±1.5px, invisible at this size — both
rows of the contact sheet were the same body twice. Then `fem` + `slim` gave
shoulders of 14.4px against a 14.6px head. Treating that as a failure was the
wrong guard: the target reference intentionally uses a rounded head wider than
the narrow shoulder line. `MIN_SHOULDER` now protects miniature readability,
not head-width parity, and the model difference combines real shoulder width
with restrained waist-to-hem contrast. Anything
hung off the body — arms, hands, collar — derives from the model's shoulder, not
the build's half-width, or it floats in a gap beside the chest.

**`seat` and `surface` are contracts, not decoration.** `seat` makes personas
sit on it; `surface` makes `stacks` items rest on it. Both resolve at RENDER
time only — the stored gx/gy never changes.

Workstation contact follows those same render-only rules. A separately stacked
computer or laptop replaces the desk's integrated laptop; moving that equipment
off the desk restores the integrated one. Keyboard deck dimensions in
`lib/workstations.js` are shared with the artwork. A nearby desk chair facing
the keyboard supplies two projected hand contacts during focus, with a small
typing movement. Other seats retain their existing poses. The resident inherits
the chair's mirror, while soft floor seating stays undirected. Near-side desk
chairs and their sitters paint after the desktop, including when the chair is
empty; a wide desktop's front corner must never cover the sitter's head.

The Loft and Cozy study chair cushions tuck 0.08 tile beneath the worktop and
clear the drawer cabinet. Existing saved furniture coordinates remain intact;
applying the preset loads its revised chair position. The figure still uses
the established front/rear silhouette rather than a new quarter-view rig.

---

## 3. Construction

Reach for a shared helper before drawing faces by hand. These cover most
of the catalog:

| Helper | For | Why it's shared |
|---|---|---|
| `TintedBox` | any box | contact shading + correct face tones in one place |
| `SoftBox` | horizontal upholstery | rounded footprint with thickness and two shaded sides |
| `PaddedPanel` | upright upholstery | curved crown/corners, shell thickness and optional waist |
| `PlantPot` | potted plants | taper + lip + soil (see §5) |
| `Vessel` | straight cookware | stockpot — rolled rim, straight wall, planted base |
| `RugGround` | rugs | ground + inset lighter field, so the border is an AREA |
| `Fringe` | rug edges | strands in GRID space, so they land at the right screen angle |
| `Planks` | tabletops | seams; a bare slab reads as flat-pack |
| `ScreenFace` | screens | glass inset in its bezel + a hint of picture |
| `isoBox` | raw geometry | when a helper genuinely can't say it |

`IsoRugItems.jsx` owns every rug sprite plus the private `RugGround` and
`Fringe` construction helpers. Add new rug silhouettes there and keep only
their stable `ISO_SPRITES` registrations in the root furniture module.

**Detail belongs in the helper before the individual sprite.** One edit to
`TintedBox` raises the whole catalog; an over-detailed bookshelf beside a
hundred flat boxes looks *worse* than uniform.

- **Boxes**: `TintedBox`, never hand-rolled faces.
- **Round things**: `Vessel`, or bottom ellipse → straight side → top ellipse.
- **Wall items**: draw inside `<g transform={skewY(SKEW)}>`, y=0 at the floor
  line, negative y upward.
- **Flat things**: `floorPatch(gx, gy, dx, dy)` — a diamond in the floor plane.
- **Derive texture from POSITION, never `Math.random`.** A scene render must
  not generate a different floor pattern.

Kitchen and tabletop objects still follow the two-to-three-tone rule, but their
materials must be identified by construction rather than a broad glossy wash.
Metal uses rolled rims, supported handles, rivets and narrow edge catches;
ceramic uses a foot, visible interior, wall thickness and seated lids; timber
uses corners, end grain and thin boards; food uses irregular crowns, overlapping
forms and cut faces. Avoid perfect domes, repeated circles and full-height white
highlight bands—together they make unrelated materials look inflatable.

---

## 4. Colour

Production beds have independent blanket, frame, sheet and pillow materials. The blanket keeps the existing tint; secondary choices are saved per bed. Restore authored material defaults before rendering another placement from a shared GLB, and pass the same colours to the sleeping foreground cover and SVG fallback. See [furniture colours](ROOM_MODEL_INTEGRATION.md#furniture-colours) for controls and data ownership.

- Main material: `var(--tint, <fallback>)` via the `tinted()` helper.
- **Shading is translucent BLACK; highlights are translucent WHITE.** Never a
  fixed darker hue — the user can tint almost anything, and a hard-coded shade
  only works for the colour you happened to pick. (The CHARACTER refines this
  pair to cool-dark/warm-light — see §10; furniture keeps plain #000/#fff.)
- Items with no sensible single material opt out with `tintable: false`
  (6 of 131 — screens, the Kenney PNG renders, multi-coloured things like a
  stack of books).

Standard opacities, so faces match across the catalog:

| Surface | Value |
|---|---|
| Left face (front-left) | `#000` @ 0.16–0.20 |
| Right face (front-right) | `#000` @ 0.30–0.34 |
| Top face | no overlay — it faces the light |
| Top-edge light catch | `#fff` @ 0.13 |
| Contact band at the base | `#000` @ 0.15 |
| Sunk panel / recess | `#000` @ 0.13–0.20 |

**Light is cast by the SCENE, not by the sprite.** A light source declares
`glow: [radius, strength]` (20 items do) and `IsoRoom` draws one warm pool per
source, dimmed together by `ISO_TIME.glow`. Never draw a light pool into a
sprite: five once did, and they stayed at full brightness at noon, which is
exactly what made them read as stickers rather than as light.

---

## 5. Plant pots

Called out because every plant got this wrong until it was fixed. A
straight-sided box with leaves in it reads as *a box with leaves in it*. Three
things make it a pot, and all three are silhouette rather than surface:

1. **Taper** — the foot is ~70% of the rim, so the sides slope inward.
2. **A lip** standing slightly proud of the body at the top.
3. **Soil sunk below the rim**, so you are looking INTO something.

`IsoPlantItems.jsx` owns the shared potted-plant family. Its exported `PlantPot`
does all three and remains available to the cactus still living in the root
furniture module; its private `PlantBase` wraps the shared pot. A bonsai
keeps its shallow rectangular tray — that IS what a bonsai grows in.

---

## Furniture cohesion

`IsoSeatingItems.jsx` owns beds, dining chairs, desk chairs, armchairs and sofas.
`IsoItems.jsx` keeps their public registry and bed-cover re-export, so scene
consumers do not need to know their module boundary. Armchair/sofa share a
joined upholstered hull, short warm timber feet and rounded projected caps.
Dining chairs and bed woodwork use the same warm timber family. Tints change
cloth surfaces while timber stays timber.

The November 11 revision joins the actual projected arms and back, correcting
the exposed ends left by the earlier upright-panel construction. The lower
arms and higher back meet without horns in the rear view.
Sofa cushions are 17px, armchairs 18px, desk chairs 21px, dining chairs 17px and
bed mattresses 15px. Chair bases were lowered on November 13; the seat pad
and occupant follow the catalog height. Bed and sleeping foreground cover reuse one duvet drawing,
with a thin top layer and curved hanging hems rather than a solid cuboid.
Do not change geometry/seat anchors to compensate for a cosmetic revision.

The November 13 base correction lowers wooden/desk chairs to 17px/21px seats
and 34px/37px total height. Legs and pedestal shorten; backrest height above
the seat and the thin seat layers are preserved. Common places derive occupant
height from the same catalog. The folding screen has three
linen leaves joined at shared hinge axes, with grounded timber stiles. See
[the refinement record](ROOM_MODEL_INTEGRATION.md#chair-base-correction--2026-11-13).

Current furniture references: [catalog sheets](model-review/catalog-3d/README.md),
[Loft workstation](model-review/loft-focus.webp) and
[front/rear seating contacts](model-review/README.md). Supplied design photographs
and their useful cues are in [artwork references](ART_REVIEW.md).

## Pet size, form and growth

`PET_DISPLAY_SCALE` in `lib/pets.js` applies an additional render-only species
factor: cat 0.8, dog 1, rabbit 0.76. The SVG assembly and room contact shadow
share it; carrying and appearance previews inherit the same artwork transform.
These smaller silhouettes retain the ground anchor, saved adult size, growth
stages and placement footprints. Regenerate the pet pilot's source comparisons
before exporting meshes so its measured adult heights follow the live drawings.

Pet lifecycle rules live in `lib/pets.js`, separately from the SVG artwork and
the focus timer. New adoptions sample a permanent adult size (78–100% of the
classic model) and one of three body forms: natural, slender or round. Profile
allows changing the form and adult size (75–100%). Existing saves without these
fields keep their classic adult appearance.

New pets spend two days as babies and five days as teens, reaching adulthood
after seven days. Each placement stores `growth: { ageMs, startedAt }`: elapsed
age at the last change and an epoch-millisecond start time, or `null` when
paused. Pausing snapshots elapsed age; resuming continues from that snapshot.
Offline time counts while growth is enabled. Profile can select a stage or
disable growth to keep the current age. No database migration is needed for
these optional room JSON fields; backend validation bounds their values.

Baby/teen/adult body scales are 58/82/100%, with proportionally larger heads
for younger pets in standing, rear, resting and carried artwork. Scale around
the existing ground anchor so feet stay planted. Forms remain within the adult
footprint; growth never moves furniture or changes pathfinding. Room, carrying,
Profile and room previews reuse the same appearance calculation. Body form
changes only the torso: face, ears and paws retain their own proportions.

Pet silhouettes use one connected body mass with clipped coat markings.
Cats/dogs have one eye and a projecting muzzle in profile, two eyes in front,
and a faceless rear. Rabbits have authored profile, rear and carried poses;
their ears live inside the whole head's growth transform. Keep the head
overlapping the neck and leave visible front paw tips beneath the torso.
Corgis retain short legs in every facing. Walking torso motion lifts slightly
while support paws stay outside that animation, preserving floor contact.

`usePetGrowthClock` schedules one next-stage deadline per mounted room, catches
up on focus/visibility changes, and cleans up on unmount. The open Profile also
refreshes its countdown labels each minute. Do not attach a ticking interval
to each pet or involve the focus timer provider.

The art sheet includes 135 stage/form/pose combinations. Reviewed captures:
[cats](model-review/cat-growth.webp), [dogs](model-review/dog-growth.webp) and
[rabbits](model-review/bunny-growth.webp).

The November 14 [profile/resting refinement](PET_PROFILE_REFINEMENT.md) replaces
the upright sleeping-tail loop and oversized belly marking with grounded tucked
poses, a clipped chest marking and connected profile anatomy. The current growth
review sheets include six poses per age/form, including walking; the general art
sheet retains its five-pose fixture set. `npm.cmd run qa:pet-profiles` in the
furniture workshop checks all fifteen looks through sampled animation phases.

## 6. Motion

- Decorative motion uses the existing CSS keyframe classes: `room-sway`,
  `steam-puff`, `animate-flicker`, `room-flicker`, `resident-type`. Miniatures
  stay still, widget mode pauses the hidden scene, and live scenes respect
  reduced motion. CSS animation still costs rendering work even without a
  React render; new details do not automatically need animation.
- **A CSS animation's `transform` overrides an SVG `transform` attribute
  entirely.** Put the attribute transform on a wrapper `<g>` and animate a
  child. (Hit twice; the desk plant's foliage once dropped 16px into its pot.)
- Every animation class must appear in the `prefers-reduced-motion` block.

---

## 7. The review loop

Automated checks cannot tell you a kettle looks like a goat. Do both passes:

1. **Contact sheet, at 2× or better.** Render every affected sprite into one
   labelled grid and look at them side by side. This is how five rugs were
   caught being untextured diamonds next to two properly woven ones, and how
   the campfire/horns/bread-bin trio were caught.
2. **Then in a real room.** Scale, occlusion and depth only show up in place —
   that is where a staircase was found ascending toward the viewer, a monitor
   painting over its own tower, and an archway hidden behind a bookshelf.

Then the mechanical checks: `npm run lint`, `npx vitest run`,
`npm run build`. `IsoItems.test.jsx` renders every catalog entry in both
orientations, so a throw is caught — but it says nothing about whether the
thing is recognisable.

---

## 8. Adding an item — checklist

- [ ] Catalog entry in `lib/isoCatalog.js` with `foot`, `hitH`, and any of
      `stacks` / `surface` / `seat` / `wall` / `glow` / `tintable: false`
- [ ] Listed in exactly ONE `ISO_ITEM_GROUPS` section (a test enforces this —
      a key missing from the sections can never be placed)
- [ ] Sprite in `IsoItems.jsx` or one focused `Iso*Items` family module,
      drawn for a footprint at (0,0)
- [ ] Registered exactly once in `ISO_SPRITES`
- [ ] Passes the five silhouette rules at 30px
- [ ] Reviewed on a contact sheet, then in a room
- [ ] **Not** added to a preset room by default — see `docs/DESIGN.md`; presets
      are deliberately kept clean at ~15 pieces and are not a shop window

## 9. The profile view (2026-08-17)

Personas draw THREE facings — front, profile, back — plus mirrors; animals
draw profile (their walking pose), front and back. Rules the profile round
established:

- **A profile is its own drawing, never a squeezed front.** Torso narrows to
  ~0.6× and is an ASYMMETRIC S, not the symmetric `torsoGeom` slab (a slab
  read as a plank — owner, 2026-08-17): the chest carries forward above the
  waist, the belly tucks in below it, the seat sits back at the hem — each
  deviation under a px. The head unit leans 0.7px forward with the chest,
  or it reads as a slump. Both legs stand near the centre line (near a
  half-step ahead of far); knees bend FORWARD; shoes point where the body
  faces (long toe, stub heel); ONE arm shows, hanging at the centre line
  with the elbow bowed back (`Arm` with a tiny `sh` does this for free) and
  casting a soft shadow onto the torso behind it — without one the sleeve
  reads as a stripe painted down the body; the face is `SideFace` — the
  nose bump breaking the skull's front edge is the single mark that says
  "side view".
- **Profile hair is the wig method in profile space.** `sideWigPath` walks
  fringe tip → over the inflated crown → down the BACK of the skull → carved
  forward along the nape → up the cheek. Styles override `side` (and
  `sideLength` for masses hanging behind the shoulders — never reuse the
  symmetric front `length`, half of it would cross the face). High-rim cuts
  (two block, undercut) need a LEVEL bottom edge — the generic's cheek dip
  painted a blindfold across the eyes.
- **Bottoms are `PANTS_FORM` entries** (body.jsx): geometry flags
  (shorts/bare/slim/wide/straight) plus marks (crease, turn-up, cuffBand).
  Skirt kinds render bare legs; the flare is the ASSEMBLY's, drawn at hip
  level under the torso.
- **Coats are the same registry with the colours rewired**: shell in
  `coatColor`, opening shows the top's colour. A coat's `side` must run its
  opening sliver to the shell's own front edge, or it reads as a stripe. If
  the shell covers the full torso first (the blazer does), restore the top in
  the opening and repeat its defining accent via `topKind` / `topAccent`; a
  blazer that hides the selected tie is not a layered outfit.
- **Shoes are a slot** (`FrontShoe`/`SideShoe`, switched on `SHOES` kinds):
  the classic chunky oval IS the sneaker; each other kind is an outline
  change (boot shaft, heel spike + lifted arch) or one mark (loafer band,
  Mary Jane strap). Boots draw after the trouser, so legs tuck in for free.
- **Facing comes from the screen direction of a glide** (IsoRoom's roam
  tick): vertical-dominant → front/back, otherwise profile. In a 2:1 room
  every single-axis grid walk is horizontal-dominant, so profiles carry most
  of the wandering — which is exactly why they exist.

## 10. The wardrobe's light (2026-08-17)

Research-backed doctrine (cel-shading + fashion-flat practice, adapted to
user-picked colours). The torso was the only unshaded surface on the figure,
which is most of why clothes read flatter than the body wearing them.

- **ONE light: above, slightly in front, from screen RIGHT.** Every form
  shadow and highlight on the figure answers to it — hair sheen, torso
  crescent, both arms (lit on their screen-right edge, NOT their outer
  edges), both legs. A mark that disagrees reads as a part from another kit.
- **Three paints, one module** (`character/body.jsx`): `SHADE` (#221638,
  cool violet-dark) for FORM shadow — translucent black scales a colour
  toward grey, a cool dark keeps it alive with less value drop; `GLINT`
  (#fff3e0, warm off-white) for highlights — pure white reads as chalk;
  neutral `#000` stays for CREVICES (under a hem, inside a pocket mouth,
  armpits — occlusion is airless, not cool). All translucent, so any picker
  colour survives.
- **The assembly casts the light, the registry declares the fabric.** The
  form-shadow crescent, lit shoulder, chin shadow and hem-onto-bottoms band
  are drawn ONCE in `character/index.jsx`, over whatever is worn — a new
  garment models correctly with zero shading code. A registry entry declares
  `finish: {shade, glint}` (knit is matte, nylon sheens — material is an
  axis separate from colour), `cuffs: true` (ribbed wrist), and
  `drape: true` (cloth hangs past the hem → the hem band stands down:
  dress, cardigan).
- **Luminance-adaptive strengths** (`toneFor` in lib/tint.js): on near-black
  fills the shadow dies, so the highlight carries the form; on cream, the
  reverse. Multiply every form mark by the matching factor.
- **Occlusion at EVERY overlap** — under the chin, under the hood, under the
  top's hem onto the trousers, a coat's edge onto the shirt, the sleeve hem
  at the elbow. These 1–2px dark bands are the highest-value marks per pixel
  and read at any scale.
- **Folds: two per figure, at real gather points only** (a skirt's waist),
  drawn as tapering SHADOW WEDGES, never stroked lines, never symmetric.
  Everything else stays smooth — a taut plane at 57px has no folds.
- **Fixed anchors the tint never touches**: shoe soles, `STITCH` ochre
  topstitch (denim's one defining mark), `BRASS` dungaree buckles. A small
  fixed material is what makes a recolour look designed.
- **Guards**: `character/palette.test.jsx` lints every garment's paints
  against the allowed set (colour slots + anchors + overlays) — mutation
  verified; the art sheet renders tops and coats in three colourways
  (mid/dark/light), because single-colourway review is exactly how the
  first too-faint mark set shipped.

## Shared construction and seated-pose status

Body customization now has two layers. `BODY_SIZE_PRESETS` supplies Compact,
Balanced, Tall and Broad starting geometry, while the existing width,
shoulder, leg and torso sliders remain independent. Applying a body template
changes only those four numeric axes; it never replaces skin, model, face,
hair or clothing. The wardrobe adds a tank with genuinely bare arms and
skin-cut armholes, cargo pants with pose-specific flap pockets, and sandals
whose exposed foot uses the selected skin colour in front and profile.

These pieces follow the existing silhouette rule: they earn catalog entries
through visible construction at room scale, not a renamed colourway. Tests
pin catalog/art registry parity, bare-sleeve wiring, pockets in standing,
profile and seated poses, skin-aware sandals, and meaningful size-template
differences across both models.

The experimental chair perspective rig was removed after the owner's visual
review. Seating keeps the coherent front/rear assembly, now with three
authored lower-body poses sharing the existing lap clothing, front shoes and
activity gestures. The removed prototype combined
a skewed torso, substituted profile head, overlapping knees and fixed hand
anchors; that assembly must not be reinstated as a completed design.
Any future three-quarter desk pose still needs matching garment and limb
planes, reviewed in closeups and on actual furniture before animation.

`TintedBox` projects its subtle top bevel from the box's own `gx`/`gy`, so
raised/off-centre volumes receive the same edge construction. It keeps the
existing footprint, height and contact shading. `LeafCluster` supplies an
irregular canopy outline with broad lit/shaded masses; compose unequal
clusters and visible branches, rather than using it to give every species
the same tree silhouette. New plant species still require authored leaves.

## 11. Soft volume (2026-08-19)

The "actual modelling" pass (decision record: docs/MODELING_ROADMAP.md).
`character/volume.jsx` defines one reusable SPHERE gradient: an off-centre
radial highlight biased up toward screen right with a cool core shadow at the
lower-left rim. It draws under the hard cel marks on the resident's head and
pet masses (`vol` on CatFace/DogHead, overlay ellipses on body masses). The
former torso cylinder was retired in the compact-human pass: combined with a
hard crescent and lower band it modeled one tiny garment three times.

Rules, each load-bearing:

- **Translucent neutral stops only** (GLINT/SHADE with opacity, never a
  solid mid-tone) — the same recolour bargain as every crescent.
- **Subtle by rule.** The furniture is deliberately flat three-tone; a
  figure shaded much softer than its sofa reads as pasted from another kit.
  The head gradient is deliberately reduced; clothing uses a single hard
  side-shadow instead.
- **Per-instance ids** via useId — SVG ids are document-global and one room
  renders many bodies (the print-clipPath lesson).
- **Marks paint under the volume**, so stripes and patches curve with the
  body instead of sitting on it; crisp features (eyes, nose, whiskers) stay
  ON TOP.
- **Never SVG filters** (feGaussianBlur/feDropShadow): they force
  filter-region re-rasterization every animation frame — gradients are free
  GPU paint servers, filters are the CPU bill the memo'd scene avoids.

## Resizable standalone furniture

The bed builder in `prototypes/furniture/src/models/bed-models.mjs` is shared by the workshop export and the app's size variants. Use explicit closed geometry with fixed material roles and physical edge thicknesses; expand interior spans rather than scaling a complete bed. `furnitureDimensions.js` owns canonical tile bounds and pillow distribution for both mesh and SVG paths. The authored 2×2.8 default remains the GLB; opt-in variants use half tiles from 1×2 to 4×4. Keep seat height and character dimensions fixed, and move long-bed sleepers toward the pillow end. [Integration and controls](ROOM_MODEL_INTEGRATION.md#resizable-beds) describe persistence and renderer ownership.

The shared `resizable-models.mjs` dispatch now also covers sofas, workstation desks and six shelf styles. Add supports when widening a span; distribute cushions with fixed padding thickness. Shelf contents are complete objects/stacks fitted into real board bays, with space around intermediate posts. Desktop equipment never scales with its supporting desk. Wall shelves keep their wall mounts, and height/seat/surface anchors stay fixed. The [coverage table](ROOM_MODEL_INTEGRATION.md#shelves-sofas-and-desks) records every supported type and range. All 225 supported size combinations receive closed-geometry and physical-contact checks.
