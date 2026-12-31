# Rubric: motion (UI animation, motion graphics, character and sprite animation)

How to read the artifacts:
- **Filmstrips.** Read tile by tile, left to right and top to bottom. Each tile is stamped with its time in ms; `manifest.json` maps every tile to a time.
- **Sampling.** Most strips are samples (their `shows` says the rate), so a one-frame glitch can fall between tiles. `dense-*` strips show every frame around a sudden jump or stall the capture script detected (`motion_events`); judge whether it's a defect or intended. If motion looks suspicious and no dense strip covers it, add a `requests` entry for full-rate frames of that window.
- **Motion trails.** These average several frames into one image. Whatever is still stays sharp; whatever moves leaves ghosts along its path.
- **Scrolling ground.** If the ground or background scrolls, a planted foot must move exactly with it.
- **Measurements.** Treat `freeze_segments` and `black_segments` as facts, not verdicts. A hold can be intentional.
- **Timing.** If `capture_timing` is `exact`, uneven spacing between tiles is real, not a capture glitch.
- **Motion numbers.** Each tracked element in `animation.tracks` has `duration_ms`, `easing_shape` (from its speed in each third of the move, `speed_by_third`), `overshoot_pct`, `anticipation_px`, and `end_speed_share` (near 1 = it stops dead with no settle). `animation.choreography` covers every moving element: how many, over what window, and `same_motion` when most of them move alike. Cite them as `measurements` (for example `anim.animation.choreography.same_motion`). They're facts; whether they're wrong depends on the brief and the personality it asks for.

### `fidelity`: the motion the brief asked for
The right thing moves, in the right style ("bouncy", "subtle", "cinematic"), with the right duration and loop behaviour.

### `timing`: speed and rhythm
- UI micro-interactions run about 100–200 ms, small transitions about 200–300 ms, larger moves about 300–500 ms.
- Nothing is sluggish, and nothing is too fast to follow.
- Spacing between frames matches the intended speed, with holds where the eye needs them.

Red flags: everything the same duration; a 1.2 s button hover; text animating out before it can be read; a cascade that keeps the user waiting well past 500 ms after the first thing moves; exits as slow as entrances.

### `easing`: acceleration
- Physical and UI motion speeds up and slows down.
- Entrances ease out; exits ease in.
- Overshoot appears only where it means something.

Red flags: constant-speed (linear) movement on anything physical, which shows as equal spacing across every tile and an `easing_shape` of linear; robotic starts and stops (`end_speed_share` near 1 on something that should settle); an entrance that eases in, or an exit that eases out; bounce on everything.

### `arcs`: paths
Limbs, heads, thrown objects and most natural moves travel on arcs. Trace them in the trail.

Red flags: straight-line limb motion; zig-zag paths; arcs that kink.

### `continuity`: smoothness
- No pops, jumps, jitter, flicker, sudden resets, or duplicated or dropped frames.
- Loops are seamless: compare the last tiles with the first.
- Things that should be static stay pixel-still.

Red flags: an element teleporting between neighbouring tiles; a loop that visibly snaps back; shimmering edges.

### `weight`: physics and believability
- Anticipation before big moves; follow-through and overlap after them.
- Squash and stretch keeps the volume constant.
- Contact and gravity are plausible, and heavy things move slower.

Red flags: objects stopping dead; floating with no reason; stretch that changes the volume; a big move with no wind-up and no settle, so it feels weightless.

### `character`: bodies (characters and creatures only)

**Read the rig first**, from the frames, because it decides what counts as a defect:
- **Jointed limbs** (you can see elbows and knees): everything below applies.
- **One-piece limbs** (each arm and leg is a single rigid block: Roblox R6, Minecraft-like, toy and many low-poly bodies): there is no knee or elbow to bend. Straight legs, a scissoring stride, and limbs that slide a little out of or into their sockets to reach, crouch or clear the ground are how these bodies are animated, not defects. Judge what they can do: torso lean, twist and drop, big readable arcs, contact, timing and overlap.
- **Checking for foot slide:** follow the edge that touches the ground, not the middle of the foot. A foot rolls from heel to toe, so its middle travels less than the ground does, most of all on a block foot. It's a slide when the touching edge itself drifts.
- **Creatures and machines:** judge weight, contact and order of movement. Don't expect a human gait.

- Walk and run cycles have readable key poses: contact, down, passing, up.
- Feet stay planted during contact, with no sliding.
- Knees and elbows, where the rig has them, bend the right way, and limb lengths stay constant.
- Hips and shoulders counter-rotate, and arms swing opposite to the legs.
- The body bobs: lowest at down, highest at up. Head and hands travel on arcs.

Red flags:
- sliding feet (smeared feet in the trail)
- jointed legs that never bend, pivoting like scissors from a single hip point
- a limb that stretches, or that hangs in the air with a clear gap to the body while the pose is held
- a foot sinking through the ground
- the arm and leg on the same side moving together
- no vertical bob

### `staging`: readability
- It's clear where to look: one element leads, and the rest support it with less distance or later timing.
- The main action isn't clipped by the frame or hidden behind other motion.
- Secondary motion supports the main action and doesn't compete with it.

### `purpose`: does the motion earn its place?
- The motion communicates state, hierarchy or story; it isn't decoration slapped on everything.
- In any reduced-motion captures, big movement is removed or softened.

### `render`: technical quality
- Steady frame rate.
- Crisp edges and text.
- No tearing, banding, z-fighting, objects clipping through each other, or compression smear.

## Slop checklist: motion

Same rules as for pages: a row counts only when it's visible in the strips, trails, paths or curves, the brief didn't ask for it, and it's a default rather than a choice. File each hit with `pattern` set to the row's id, and name the element and the time in `at`.

| id | The tell | Not slop when | Criterion · severity |
|---|---|---|---|
| `M1` | **One entrance for everything:** every element (headings, cards, charts, even labels) fades up the same distance, with the same duration and an evenly stepped stagger, so nothing leads. `choreography.same_motion` flags it | A set of equal items (list rows, a grid of thumbnails) staggering in, while the rest of the screen arrives differently | purpose · major if it's the whole screen, else minor |
| `M2` | **One curve, one duration:** every move shares the same easing and length, big panel and small icon alike, or everything moves at constant speed | Tiny UI where the moves really are the same size | timing · minor, major with linear on physical motion |
| `M3` | **Pop-in:** something appears or vanishes between two frames with no transition while the things around it animate, or the layout jumps when it lands | A hard cut the brief asks for | continuity · major |
| `M4` | **Perpetual idle motion:** decoration that floats, pulses, bobs or shimmers forever and competes with the content | The brief asks for an attention pulse, or it's a loading indicator | purpose · minor, major if it pulls the eye off the main action |
| `M5` | **Bounce on everything:** overshoot on text, modals and panels that have no weight to carry | Playful brief, or one deliberate spring on a primary action | easing · minor |
| `M6` | **Weightless motion:** big moves start and stop at full speed or ease the wrong way, with no wind-up, no follow-through and no settle, so things glide instead of having mass | Motion meant to feel mechanical: a tab indicator, a progress bar, a ticker | weight · major on characters and hero motion, else minor |
