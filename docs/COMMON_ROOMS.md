# Common rooms: fixed places to settle together

Status: Common Cottage, Willow Pond and Grand Library implemented. Enter through Friends,
drag your character onto a glowing open seat (or click the temporary top-centre
hint for accessible buttons), and use the bottom-left back arrow or Escape to leave.
The personal home remains independently editable.
This document records the feature direction and the remaining art work.

## Occupant profiles — November 14, 2026

Click another occupant's figure or name tag to open the same centered profile
popup used by Friends. Figure buttons also support Enter/Space. All three places
support this, including neighbours such as Ivy who are outside the Friends list.
Your own character keeps its pickup/seat-selection controls. Profile targets are
inactive during seat selection or a carry, so reading a profile cannot change
your seat or intercept a drop.

`CommonRoom` owns the selected identity and invocation target; the shared
`FriendProfile` owns its native dialog lifecycle and dismissal. Known friends
reuse their account display name/avatar. Other occupants use their authored name
and an initial, with the same deterministic username-based facts. The existing
30-second room clock supplies the same daily/weekly study policies. Opening a
profile adds no timer, home-room write, camera change or chat/visit request.

The selected identity stays readable if presence changes while the popup is
open. Closing returns focus to the invoking figure/name if it still represents
that person; if the seat now belongs to someone else, focus returns to your own
character. The SVG scene is an accessible group containing named buttons.
Common-room chat's capture shortcut yields to modal events, so Escape closes the
profile while retaining an open composer and its draft. The normal room/chat
Escape flow resumes after dismissal.

Verification covers 42 focused component/data tests, lint/build and seven native
profile browser scenarios, including all three places, name/figure/keyboard/touch
activation, matching Friends facts, non-friend profiles, unchanged home/camera,
chat draft retention and guest pickup/drop. Unit coverage also replaces an
occupant in the same seat while their profile is open. The final common-room
browser cases are rechecked after the focus-identity guard. Local structural
self-review follows project boundaries; the shared toolkit remains unavailable.
The matching main-channel EXE is rebuilt and package/startup checked. Evidence is
ignored under `build/skill-verification/common-profiles/`; temporary helpers,
browser output and test data are removed after saving the selected captures.

Current popup captures: [Library occupant](screenshots/69-common-profile.webp)
and [390px touch layout](screenshots/69-common-profile-small.webp).

## Loading a place — November 13, 2026

Opening a common place now shows a named loading screen with progress from that
place's actual image requests. Return home and Escape remain available, and the
focus timer stays usable. The lazy scene chunk has the same feedback before
model preparation can begin. The strings are translated in all five languages.

`CommonRoomEntry` resolves the authored props and leases each unique image from
the existing `catalogImages` cache before mounting `CommonRoom`. As of December
10, preparation gets up to 1.2 seconds after the scene code is available.
The room then opens with SVG for pending props and replaces them as each model
is ready. A slow asset can no longer hold the whole room on the loading screen.
Both paths use `commonPropModelOptions`, so preparation includes the same
colour, rotation and desk equipment as the final scene. Repeated furniture
shares work. The short head start limits how much SVG artwork needs to be
drawn for a cold visit. The bounded cache and serialized renderer still own
URLs, source meshes and GPU mutation.

In a local Edge run with the Library rug request held, the previous build
was still on the loading screen after five seconds. The revised build
opened in about two seconds including navigation, then swapped in the 3D
rug when the request was released. The same visit stayed mounted.

Progress belongs to this place: a drawer or an abandoned visit cannot hold its
loading screen open. Unmounting releases preparation leases; late work cannot
reopen a cancelled visit. Errors settle to the existing SVG fallback and Retry
models action. Once opened, a place stays mounted through retries and seat
changes. A fully cached return opens immediately without an artificial delay.
The seat hint's five seconds begin when the scene appears. Entry and cancellation
use the existing visit state; home layout/camera and timer state stay with their
existing owners.

The same local Edge measurement before/after this change recorded Grand Library
first entry at approximately **2.15s → 1.08s**, with cached returns **0.23s →
0.26s**. Both scenes had 126 catalog model placements and roughly 5,070 final
DOM nodes. Long tasks over 50ms fell from five to two during the first visit.
These are single-run development-machine observations, including navigation and
a 100ms screenshot-settling interval; they are not a WebView2 hardware benchmark.
The architecture and resident artwork still have their normal mounting cost.

Verification passes 1,643 frontend tests (one optional generator skipped), lint,
build and 17 browser scenarios across loading, existing model integration and
startup/small-window smoke coverage. New cases hold an actual Library asset or
the lazy chunk, test partial progress, cancel a visit, open Willow Pond while an
old Library request is pending, and retry a failed model without resetting the
guest. Unit tests also cover StrictMode, unrelated requests, warm entry and image
disposal. Structural self-review follows the local project boundaries because
the separately installed shared toolkit is unavailable.

Current loading captures: [desktop](screenshots/67-room-loading.webp) and
[390px window](screenshots/67-room-loading-small.webp). They come from
`e2e/room-loading.spec.mjs` with a real isolated backend and a deliberately held
runner GLB, rather than a simulated screen. Running that test recreates both PNGs
under its Playwright output directory; the documentation copies are WebP.

Main-channel desktop build `44bf3b449ae840379f9f929fd32e501a` matches its source,
embedded bundle and update manifest and passes its isolated frozen self-test.
Evidence is kept under ignored `build/skill-verification/room-loading/`;
temporary capture helpers, raw outputs and disposable databases are removed.

## Shared visit behavior

Each place card names everyone currently in its live simulated gathering before
you join. Inside, close-set labels identify every seated neighbour and mark your
own character as `You`; each neighbour's outlined heart fills with the existing
friendship tally, while the user's label stays unadorned. The labels paint above the room rather than entering
its furniture depth order.

Every joined place also has a compact bottom-left room chat. `Enter` or `/`
opens and focuses it when no other control is active; `Tab` opens the people
list only while the composer has focus, so normal keyboard navigation remains
available everywhere else. The first line welcomes the local user by name and
later presence changes add one joined/left line. A sent line receives one
delayed response from a neighbour who is still present, using the same authored
voice and focus/break-aware timing as Friends chat. The people list can mute the
local composer, pause incoming room chat, or locally mute an individual NPC.
These controls and the bounded transcript last only for the current visit: room
chat is simulated presence, not a backend conversation or multiplayer claim.

The first pass includes a raised reading floor with solid steps, a shared
study and lounge, six explicit seats and three simulated neighbours. Its
second art pass follows the supplied warm communal-study reference with
panelled walls, curtained windows, wall art and shelves, a vine-and-bulb
partition, clustered plants, layered rugs, active desktops and catalog-driven
lamp pools. Detail stays around edges and thresholds so all six seats remain
readable. Fixed props reuse the refined seating, storage, lamps and species-specific plants.
The renderer is `components/CommonRoom.jsx`; the scene manifest and seat
rules are `lib/commonRooms.js`. `lib/commonPresence.js` owns the familiar cast
and turnover rules; `hooks/useCommonPresence.js` owns the slow scheduler and
session lifecycle. Occupancy lives only in the store's
in-memory presence map and current common-room session. Entry cancels pending knocks and supersedes stale friend-room
requests. Choosing a seat does not write to the home API or its saved camera.

Current captures: [pre-join attendee roster](screenshots/26-friends.webp),
[arrival](screenshots/39-common-cottage.webp),
[raised reading seat](screenshots/40-common-cottage-reading.webp), and
[seat selection](screenshots/41-common-cottage-seats.webp). The
[open room chat](screenshots/53-common-room-chat.webp) and
[participant controls](screenshots/54-common-room-participants.webp) show the
social overlay without replacing the room. A temporary
top-centre hint invites the guest to drag their character onto any glowing open
seat, then clears after five seconds; clicking it exposes the same choices as
accessible buttons and keeps the chooser visible while it is in use. Willow Pond is
shown at [sunset](screenshots/43-willow-pond.webp) and with its
[seat choices open](screenshots/44-willow-pond-seats.webp).

Press Enter or Space on your resident to open the same seat choices after the
hint disappears. The bounded chooser sits above other HUD cards; choosing a
seat or pressing Escape returns focus to your resident. Escape while the
chooser is open leaves you in the common place.

Common Cottage also uses static floor contact shadows, shaded wall junctions
and warm light clipped to the supporting desks and tables. These additions
preserve the split-level layout and seats; they add no animated effects.

## Second place: Willow Pond

Willow Pond is deliberately not another timber-and-books interior. It takes
the pond, broad canopy, stone study area and picnic blanket from
`ss_2e86b624b56035de6e9bac0c0320ad7c11326dbf.1920x1080.jpg`, the settled
social clusters from `ss_18f591f3e019a2fa4e390c661167a536b08d6ded.1920x1080.jpg`,
and the edge foliage from `b603fdd9497a472249116e7dc02960438ef96cee.jpg`.
These are composition cues, not copied assets.

The scene keeps the same six-seat contract as Common Cottage: two chairs on
a slightly raised stone study terrace, two positions on one pond bench, and
two floor cushions on a picnic blanket. Luna, Kai and Mochi occupy one place
in each cluster, leaving three distinct choices for the user. A slim pergola
and dim bulbs frame the terrace, while three garden lanterns provide the
night light pools. The denser art pass follows the reference's layered edge
grammar: overlapping shrubs, rocks, ferns and reeds wrap the pond; tiny meadow
flowers interrupt open grass; pots, seedlings, a radio and light jar make the
terrace feel used; and tea, fruit, books and a sleeping cat turn the picnic
into a small story. The middle remains visually quiet enough that occupants
and seat targets stay readable.

`CommonRoom.jsx` retains the shared prop, person, lighting and interaction
layers. `CommonGardenScene.jsx` owns the lawn, raised terrace, curved stepping
stones and pergola; Cottage walls, windows, platform and stairs therefore
cannot leak into the outdoor place. The manifest continues to live in
`lib/commonRooms.js`, and no backend or saved-home schema is involved.

## Third place: Grand Library

Grand Library is a tall castle-style book hall with pointed arched windows,
carved bookcase bays, four rolling shelf ladders, three brass candle chandeliers and a raised
reading gallery. Warm stone, dark timber, patterned rugs and green reading lamps
give it an old academic atmosphere. It uses original SVG architecture and
existing catalog furniture; no external scene assets are required.

The 30×20 floor has just over twice the area of the previous 20×14 hall.
Thirty-six seats include six gallery armchairs, twenty chairs around two
staggered shared tables, two study pairs and two round reading tables, plus
six fireside/quiet-corner armchairs and four places on two sofas. Shared tables
have seats on both sides, while staggered armchairs and sofa corners keep the
hall from becoming repeated rows of desks.
The authored twelve-person starting group leaves twenty-four choices available; the user
arrives at the right reading desk. The gallery has its own 40-pixel floor height, solid steps and an
open balustrade. Its seat anchors, props and light clips share that elevation.
Tall shelving stays against the rear walls to preserve foreground views.
Shelf ladders share their bookcase's position and floor elevation. Their feet
project away from the wall and their tops meet brass rails near the upper
shelves; three serve the raised gallery and one serves the lower book wall.
The seat list scrolls within its bounded panel so the larger capacity never
expands the page or makes the last seats unreachable in smaller windows.

`CommonLibraryScene.jsx` owns only the library architecture. The shared
`CommonRoom.jsx` still owns prop stacking, people, lamp pools and seat selection.
Windows respond to time of day. Six chandelier flames and a few drifting dust
motes retain ambient motion, alongside the guest's focus/break cues. Repetitive
prop, floor-light and background-resident loops stay still in this large hall;
reduced motion silences the remaining animation too. The library
does not change decoration, saved-home state, timer or visit permissions.

Current captures: [library arrival](screenshots/48-grand-library.webp) and
[library seat choices](screenshots/49-grand-library-seats.webp).

## Experience

Add furnished common places alongside the personal, decoratable home. A common
place is designed as a complete scene: connected rooms, fixed architecture,
raised floors, lighting, props and seating composed together. Entering means
joining a place that already feels occupied, rather than furnishing another
empty room.

The first version uses local simulated neighbours, like the existing Friends
system. It works offline. Actual people joining from other installations would
require a separate networked presence and seat-ownership feature.

The user flow is short:

1. Choose a common place from the Friends drawer. The first card gives its
   name, description and population; a scene thumbnail is future polish.
2. Arrive directly in a free seat wearing the user's current character. A small
   group is already seated, with their own looks and focus/break states.
3. Select another open seat in the scene to settle there. Occupied seats show
   who is sitting there. Provide the same choices as keyboard/touch-reachable
   seat buttons; tiny chair artwork cannot be the only target.
4. Keep using the same tasks, focus timer and music controls. A change of seat
   or place never restarts a focus block or plays the HUD's boot entrance.
5. Use the bottom-left Home control or Escape to return to the saved home.

The common room has no furniture editing, catalog, floor-plan editor, tint
selection, furniture grab targets or Decorate action. Open seats get a quiet
highlight while choosing, rather than continuously flashing during a session.
Characters remain settled until the user chooses another seat. Arrival and
seat changes place the character directly; stair pathfinding is unnecessary
for this interaction. The existing carry gesture at home and on friend visits
continues to serve those places.

## First place: the Common Cottage

Design one convincing scene before making a collection. This is a connected
interior with distinct spaces, rather than a larger rectangular study hall.

| Space | Height and construction | Seats and purpose |
|---|---|---|
| Main lounge | Ground floor; sofa, low table, rug and a clear front edge | Two independently usable lounge seats |
| Shared study | Ground floor; two workstations, connected to the lounge through a cutaway partition/opening | Two study seats with clear views of their occupants |
| Window reading nook | A shallow raised floor at the back, reached by a short flight of steps; visible risers, floor thickness and a partial rail | Two window seats overlooking the lower room |
| Tea corner | Small fixed service area adjoining the lounge | Dressing and ambient steam; no additional seat in the first scene |

Six explicit seat slots allow three neighbours, the user, and two further
choices. The population rule reserves room for the user; the scene must not
randomly fill every seat and refuse arrival. Each lounge position is its own
slot even if both use one sofa sprite.

The raised nook occupies its own footprint. Start with a split-level interior,
where people are never directly under an upper floor. A full mezzanine with
inhabitable space below introduces another occlusion problem and comes later.
Architecture separates spaces without tall foreground shelves or full walls
covering the characters. The shelves belong on the rear walls. Each seat
must be visible and selectable at the default camera framing.

The references in `docs/inpso` support this direction: the loft references
use a supported raised bed, ladder and distinct kitchen/study/living areas;
the café reference uses openings, several settled occupants and deliberately
arranged furniture. These are observations of the supplied images, not claims
about another app's implementation or multiplayer behaviour.

## Fixed design, living occupants

Author the floor plan and furniture. Generate only the occupants from a small,
familiar roster. Do not randomly arrange catalog items:
it would surrender the composition that fixed places are meant to improve.

Neighbour outfit and seat stay stable while that neighbour is present. Their
focus/break activity continues using `npcActivity`, so each person has their
own routine rather than copying the user's timer. One resident joins or leaves
at a time, with the next turnover scheduled between thirty minutes and four
hours. The same store-owned population drives the Friends card and the open
room, so the pre-join roster cannot disagree with the visible seats. Arrivals
never claim the user's current chair; every population leaves at least one seat
available. A task refresh or opening a drawer does not reshuffle the room, and
an app returning after a long sleep applies only one change rather than replaying
a noisy backlog.

The original seated rig remains the baseline following the rejected pose
prototype. Fixed seat anchors make it possible to review a future authored
pose against one known chair and table, but common rooms do not fix the rig
by themselves. A window profile or keyboard reach still needs coherent
character and garment artwork before animation.

Keep the existing material and item-modeling improvements. Use the same
SVG models and character renderer, with custom architecture where the scene
needs it. A single flattened room image would make character placement,
occlusion, theme colours and live lighting harder to maintain.

## Current implementation

| Module | Responsibility | Boundary |
|---|---|---|
| `lib/commonRooms.js` | Place manifests, floor heights, fixed props and explicit seats | Stable place/seat IDs; occupancy is separate from authored furniture |
| `lib/commonPresence.js` | Pure common-place roster and 30-minute-to-4-hour turnover policy | One arrival/departure per deadline; user's occupied seat stays reserved |
| `hooks/useCommonPresence.js` | In-memory populations, deadline timer and joined session | Friends roster and visible room share one population source |
| `lib/commonChat.js` | Welcome/presence text, bounded history and responder selection | Reuses NPC voices but does not create API conversations or persistence |
| `CommonRoom.jsx` | Shared props, characters, lighting and seat interaction | Supports each place's floor heights without editable-home validation |
| `CommonRoomChat.jsx` | Visit-local transcript, shortcuts, reply timers and moderation state | Enter and `/` never steal keys from an active form/control; timers clear on exit |
| `CommonGardenScene.jsx` | Willow Pond's lawn, terrace, paths and pergola | Outdoor geometry stays separate from cottage architecture |
| `lib/isoCatalog.js`, `lib/isoRoom.js` / `IsoRoom.jsx` | Catalog metadata, placement helpers and editable-home rendering | The home format remains a single editable floor; its stair sprite does not add an upper storey |
| `App.jsx` | Chooses home, friend visit or common place; keeps HUD/audio mounted | A common place does not require `visiting.friend` |
| `store.jsx` | In-memory population and selected seat; entry and return | Seat changes do not save the home or award an arbitrary friend's visit bond |

The present stair sprite is architecture on the ground floor, not an actual
upper floor. `_lift` for a seated person or tabletop prop is also not a floor
level: those offsets do not lift the supporting floor, its lights or its
selection targets.

## Implementation boundaries

The common places use fixed-scene manifests and a dedicated renderer,
sharing models and geometric helpers with the home renderer. Do not feed
extra floor metadata through `validateIsoLayout`: its contract is the existing
editable home format. No database migration is needed for local scene data.

Place manifests and future extensions describe:

- A stable scene ID and title; framing bounds belong to the first renderer.
  Add a scene version before persisting any remembered seat preference.
- Floor surfaces with a stable level ID, footprint, material and base height.
- Authored architecture and props attached to those surfaces.
- Explicit seat slots with a stable ID, surface ID, character anchor, seat
  height, facing, pose and readable label, such as "Window seat".
- A population recipe and reviewed paint order/occlusion relationships.

Store the user's current seat by ID in an in-memory common-room session.
Seat changes validate the destination and its occupancy in one state update;
an unknown or occupied seat keeps the previous seat and gives brief feedback.
Two slots on a sofa must not resolve to the same character anchor. Changing
the user's outfit updates their figure without rebuilding the room population.

The store exposes the active place explicitly as home, friend visit or common room. Only
friend visits use the friend access/knock flow and existing visit bond logic.
Common-room participation must not award a visit to an arbitrary host. Keep
home-layout writes tied to home; returning restores its saved camera and
layout. Any future remembered common-room seat uses `services/storage.js` and is
revalidated against the scene version and current occupancy.

### Height and occlusion

Project each supporting surface at its own base height. A seated character's
vertical placement includes the floor height plus the chair height; a lamp
on an upper-level table includes that floor height plus the table height.
Contact shadows and lamp pools are clipped to the supporting surface, rather
than leaking onto the ground floor below. Camera bounds include the upper
architecture and the tops of its occupants.

The floor clip uses room coordinates. Offset floor materials translate only
their child drawing; moving the clip as well hides Willow Pond's flagstones.
Light layers apply the floor lift to both the clip and every pool together.
Do not wrap their result in an unlifted clip. These coordinate-space regressions
are covered in `CommonRoom.test.jsx`.

Tabletop props name their supporting furniture through `on`. The renderer
reuses `stackedPlacement` for its catalog surface height, bounded placement
and paint depth after the host, avoiding duplicated heights and hidden pots.

Platform faces, railings, partitions and furniture need reviewed occlusion
relationships. Adding a height value to the existing `gx + gy` sort, or
painting the whole upper floor last, does not guarantee correct overlap:
the front platform edge may hide a lower person but must not hide the upper
person's feet. For a fixed scene, author the necessary paint groups and split
long occluders where needed. Generalise only after that scene reads correctly.

Seat interaction uses the projected seat anchors/hit regions. It does not
need to infer a floor from a pointer and run the home grid-drag engine.
That is a substantial benefit of limiting interaction to seat selection.

## Pond wildlife

Willow Pond has two authored ducks. The mallard follows a closed swim loop;
the cream duck leaves by the southwest bank, walks onto the visible lawn beside
the terrace, and returns along the same corridor. `lib/commonWildlife.js`
owns their fixed routes relative to the pond prop. These are scene wildlife,
separate from adopted pets and the editable-home wandering engine.

`CommonWildlife.jsx` draws swimming and walking poses. Browser CSS keyframes
interpolate locations and switch facing/pose at the authored waypoints; there
are no JavaScript animation timers or frame-driven React updates. All layers
share the route's period and phase. Reduced motion shows the authored starting
pose; widget pause preserves animation progress. Switching reduced motion off
starts the route again. Leaving the place removes its animation styles.

The garden paints flat surfaces (including water) before ducks, followed by
bank props, furniture and people. Routes stay clear of seats and use the
authored bank exit rather than choosing random destinations. Review the
visible land leg as well as water containment: the first short landing path
was hidden behind the bench and was extended into the clear lawn.

The production-browser regression samples each route against the actual SVG
water fill, checks the shore excursion and reduced motion, and verifies that
visiting does not modify the home layout. Captures:
[Willow Pond](screenshots/43-willow-pond.webp), [occupied places](screenshots/44-willow-pond-seats.webp).

## Delivery and visual acceptance

All three places are implemented. Use the following review sequence when adding a
place or refining its architecture, art and motion. The camera is fixed;
pan/zoom and additional places remain future work.

1. Author a static scene with explicit seats, settled neighbours
   and space for a sample user. Review its separate areas and raised floors at
   room scale, including visible supports, step direction and platform edges.
2. Connect it to the existing scene session, entry/exit and seat selection.
   Keep home and friend visits independent. Reuse the settled character baseline.
3. Add restrained light, steam, foliage and activity gestures. Preserve the
   existing reduced-motion preference and dense-scene performance treatment;
   detailed architecture alone is not permission to animate every object.
4. Capture every selectable seat in idle/focus/break states, with light/dark
   outfits and body extremes. Only then add another common place.

Every place must preserve the following:

- All authored seats have distinct anchors, correct floor contact and readable
  occupants; no wall, shelf or platform unexpectedly hides them.
- Arrival guarantees a free seat, and changing seats cannot move a neighbour
  or put two people in one slot.
- The raised nook reads as a supported floor with steps, not furniture
  hovering above the lower room. Lighting and shadows agree with its height.
- Mouse, keyboard and touch users can select an open seat and return home.
- Home layout/camera, tasks, timer progress and audio survive entry and exit.
- No common-room action exposes editing controls or writes to the home API.
- Population remains stable across task refreshes, timer ticks and drawers;
  the user's character updates without reassigning seats.
- Reduced motion stays quiet, dense scenes remain responsive in WebView2,
  and normal HUD composition still fits at the supported window sizes.

Logic checks should cover seat occupancy, place transitions and preservation
of home state. Visual captures must cover every level and foreground
occluder; passing tests cannot approve the architecture or seated artwork.
