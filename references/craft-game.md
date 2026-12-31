# Craft: games

Read once per session, before building something that will be seen in play: a character animation, an attack, an effect, a HUD, a level. For movement, also read [craft-motion.md](craft-motion.md); for models and spaces, [craft-3d.md](craft-3d.md). If a skill for the engine is installed (for Roblox, `roblox-animator`), follow it for the build and use this for the look.

## 1. Decide before building

- **The camera.** Where does the player see this from, how far away, on what screen? Build and check from there.
- **The feel, in one line.** "Light, fast, a bit silly" or "every swing costs effort". Every timing choice follows from it.
- **The one thing to notice.** In each moment one thing matters most. Make it the brightest, biggest or fastest; turn the rest down.

## 2. Know the body

| Rig | What you have | How it acts |
|---|---|---|
| Jointed (Roblox R15, most humanoids) | Elbows, knees, waist | Hips lead, chest follows, then arms and hands. Knees and elbows bend one way. |
| One-piece limbs (Roblox R6, Minecraft-like) | Shoulders, hips, neck, one torso | Torso lean, twist and drop do the acting. Limbs swing big and slide a little in their sockets for reach, for crouches and to clear the ground. |
| Creatures, machines | Whatever moves | Find the heaviest part. It starts the move and stops last. |

## 3. Numbers to start from

Starting points to tune by eye, not laws. Published figures for hit pauses disagree, so the ranges are wide.

| What | Start at (60 fps) |
|---|---|
| First visible change after the player's input | within 100 ms (6 frames) |
| Light attack: hit pause | 2–4 frames |
| Heavy attack: hit pause | 6–12 frames |
| Enemy attack wind-up | clearly longer than a reaction, which takes about a quarter of a second |
| Camera shake | gone within about 0.1–0.4 s |

- **Contrast beats speed.** One slow thing, one instant thing, one hold. A move whose parts all last the same feels like a robot's.
- **Accelerate into contact.** Slow down after it, never before.
- **Shake grows faster than damage.** Keep a 0–1 "trauma" value that hits add to and time drains, and shake by its square or cube, so small hits barely register and big ones dominate.
- **Hit both sides.** The attacker's pause and the victim's reaction start on the same frame.
- **Scale the extras.** Small event, small response. If everything shakes, nothing hits.

## 4. Effects

- Build in layers with different lifetimes: a flash (a few frames), a burst (a fraction of a second), leftovers (smoke, embers, dust).
- One bright, sharp shape carries the meaning. Supporting particles are smaller, softer and dimmer.
- Point it along the strike, and make its size match the area it affects.
- If you can't see the pose through it, cut it back.

## 5. HUD

- Text at 1080p: 18 px or more on PC, 26 px or more on a TV. On phones, 18 px at 100 DPI, scaled up with the screen's density.
- Contrast 4.5:1 for text and important symbols, 3:1 when large. Test over the brightest and darkest scene.
- Put a backing, outline or shadow behind text that sits over gameplay.
- Keep the centre clear, and keep phone controls where thumbs rest.

## 6. Spaces

- Light, lines and contrast lead to where the player should go.
- Cluster props, leave gaps, and give each area one landmark.
- Offset the timing of anything repeated: trees, torches, idle crowds.

## 7. Capture it as the player sees it

See "Games and engines" in [capture.md](capture.md). At minimum: the action from the gameplay camera as a clip, plus a side view for body mechanics, plus a still with the HUD on.

## Sources

- Jonathan Cooper, *Game Anim* (2nd ed., 2021): feel, fluidity, readability, context and elegance as the fundamentals of game animation.
- Squirrel Eiserloh, "Juicing Your Cameras With Math", GDC 2016: trauma-based shake.
- Xbox Accessibility Guidelines 101 (text size) and 102 (contrast), Microsoft.
- Riot Games, League of Legends VFX style guide (2017): primary and secondary elements, honest hit areas.
- Jakob Nielsen, "Response Times: The 3 Important Limits": 0.1 s feels instant.
- Hit pause ranges: compared across several game-feel guides, which don't agree on one number.
