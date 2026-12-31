# Craft: motion and animation

Read once per session, before animating anything. The numbers come from animators and motion systems (sources at the end), not from taste.

## 1. Decide what it should feel like

Before any keyframe, answer three things and write them down:

- **Why does it move?** To show where something came from, what changed, or where to look. If it does none of these, cut it. Motion people see often (a button, a toggle) should be the shortest and quietest.
- **What personality?** Take it from the brief's words, then keep it everywhere:
  - calm, premium, editorial: longer (350–600 ms), soft decelerate, no overshoot, small distances
  - clean, professional, dashboard: 200–400 ms, standard decelerate, no or tiny overshoot
  - playful, friendly, kids: quick (150–300 ms), arcs, a little overshoot and squash on impacts
  - bold, energetic, sport: fast (100–250 ms), big distances, sharp settle with overshoot
- **What's the hero?** One element leads. It moves first or most; everything else supports it and moves less.

## 2. The principles that make motion feel alive

From Thomas & Johnston's twelve principles of animation, in the form critics check:

- **Slow in, slow out.** Things speed up and slow down. Constant speed reads as a machine. Entering: decelerate. Leaving: accelerate. Moving across the screen: both.
- **Timing gives weight.** Heavy things start slowly and stop slowly; light things snap. Same distance, different timing = different material.
- **Anticipation.** A small wind-up against the direction before a big move (a crouch before a jump, a 2–4 px dip before a card flies up). Skip it on small UI feedback.
- **Follow-through and overlap.** Parts don't all stop together. Loose parts (hair, a tail, a card's shadow, child items) arrive 50–150 ms after the body and settle.
- **Arcs.** Living things and thrown objects travel on curves. Straight lines are for machines and UI that slides along an axis.
- **Squash and stretch.** Keep the volume: if it gets 20% wider, it gets shorter. Use on impacts and soft things, never on text.
- **Staging.** One clear action at a time, readable at full speed. If two things compete, delay one.
- **Secondary action** supports the main action and never pulls the eye off it.
- **Moving hold.** Something that should feel alive at rest keeps a tiny motion (breathing), not a frozen pose.

## 3. Numbers

**Durations** (UI):
| What | Duration |
|---|---|
| Simple feedback: toggle, checkbox, press | ~100 ms |
| Hover, small icon change | 100–200 ms |
| Card, menu, modal entering | 200–300 ms |
| Big moves across a large screen | up to 400 ms |
| Over 500 ms | starts to feel sluggish in UI; save for one deliberate reveal |

Longer distance = longer duration. Exits run shorter than entrances (a 300 ms entrance, a 200–250 ms exit). Under ~100 ms reads as instant; people need about 200 ms to perceive a change.

**Easing** (Material 3 curves, a solid default):
| Use | cubic-bezier |
|---|---|
| Entering the screen | `0.05, 0.7, 0.1, 1` (emphasized) or `0, 0, 0, 1` |
| Leaving the screen | `0.3, 0, 0.8, 0.15` (emphasized) or `0.3, 0, 1, 1` |
| Moving on screen | `0.2, 0, 0, 1` |
| Spinners, progress, scrolling tickers | linear |

Springs are good for anything the user drags or flicks; keep overshoot under ~10% unless the personality is playful.

## 4. Choreography: many things at once

- **Not everything gets the same entrance.** If every element fades up the same 24 px with the same curve on an even beat, nothing leads. Give the hero its own move, let supporting items follow with less distance, and let small text just fade.
- **One origin.** Elements entering together come from the same direction or point. Mixed directions look like chaos.
- **Stagger small, total short.** 20–60 ms between items; the whole sequence done in about 500 ms after the first thing moves. Long cascades make people wait.
- **Only a few at once.** With many elements, keep roughly a third moving at any moment.
- **Settle, then hold.** Leave 100–200 ms of stillness before the next motion starts.
- **Let people interrupt.** Nothing important should wait for an animation to finish.

## 5. Loops and ambient motion

- The last frame hands off seamlessly to the first. Ease across the whole cycle, never a hard stop at the seam.
- Ambient motion is slow (seconds, not ms), low amplitude, and in the periphery. Avoid sustained oscillation around 0.2 Hz (a 5 s sway): people find it uncomfortable.
- Decoration that moves forever competes with the content. Give it a reason or let it stop.

## 6. Characters and creatures

The part critics catch most: a stick figure that moves is not a walk.

- **Walk timing at 24 fps** (Williams): ~12 frames per step is a brisk natural walk, ~16 a stroll, ~20 tired or old, ~6 a cartoon walk or slow run, ~4 a run.
- **Four poses per step:** contact, down, passing, up. Hips lowest at down, highest at up.
- **Planted feet:** the contact foot doesn't slide. Walking in place on scrolling ground, it moves exactly with the ground.
- **Counter-motion:** arms swing opposite the legs; shoulders counter-rotate against hips.
- **Joints:** knees bend forward, limb lengths never change, heads and hands travel on arcs. Hair, clothes and tails lag a few frames.
- **One-piece limbs** (Roblox R6, Minecraft-like bodies with no elbows or knees): act with the torso. Lean it, twist it, drop it. Swing the limbs wide, and slide them a little in their sockets for reach, for a crouch, or to lift the passing foot off the ground.
- **Rigging in CSS or SVG:** nest hip → thigh → shin → foot with each `transform-origin` at the joint, rotate children relative to parents, and keyframe foot positions (or solve the knee) so feet stay planted. Pure rotation keyframes almost always slide.

## 7. Don't guess: look it up

For a specific action you have no numbers for (a cat's jump, a door slamming, a heavy box landing, a bird's wingbeat, an old man's walk) and when you can search the web, search first: an animator's timing chart, a frame-by-frame breakdown, or reference footage counted frame by frame. Use those frame counts and poses. Name the reference in your report.

## 8. Build it so it can be judged

- **Seekable time.** Drive everything from one clock: CSS keyframes, WAAPI, or a `window.frameJudgeSeek(ms)` hook. Seed any randomness.
- **Cheap properties.** Animate `transform` and `opacity`; not width, height, top or left. Avoid `filter: blur()` on large areas.
- **Reduced motion.** Under `prefers-reduced-motion: reduce`, drop the movement and keep short fades.
- **Check the numbers before the critic.** The animation capture reports per element `easing_shape`, `duration_ms`, `overshoot_pct`, `anticipation_px` and `end_speed_share` (near 1 = stops dead), and `choreography.same_motion` when most elements move alike. Fix what contradicts the feel you wrote down in step 1.

## Sources

- Frank Thomas & Ollie Johnston, *The Illusion of Life: Disney Animation* (1981): the twelve principles.
- Richard Williams, *The Animator's Survival Kit* (2001): walk timings and poses.
- Page Laubheimer, Nielsen Norman Group, "Executing UX Animations: Duration and Motion Characteristics" (2020): durations, entrances vs exits.
- Val Head, "How fast should your UI animations be?": 200–500 ms range, perception time.
- Material Design 3 motion (Material Components docs): easing curves and duration tokens.
- Apple Human Interface Guidelines, Motion: purpose, brevity, interruption, reduced motion, oscillation.
- Ideas on personality and choreography also drew on the LottieFiles motion-design skill (MIT). No text was copied.
