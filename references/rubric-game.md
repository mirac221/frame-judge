# Rubric: game (gameplay, game characters and combat, HUD, VFX, levels in play)

Covers any engine: Roblox, Unity, Unreal, Godot, a browser game. Score only what the artifacts show.

- **Judge from the player's seat.** When there's a capture from the gameplay camera, it outranks a close-up: a pose that only reads in an editor close-up doesn't read.
- **You can't feel input.** Lag, controls and difficulty are not visible in frames. Don't guess at them. If a strip shows both the input (a button flash, a key overlay) and the reaction, you may count the gap.
- **Style is not a defect.** Blocky, low-poly, pixel, flat-shaded and exaggerated are choices. Judge how well the game does its own style, not how real it looks.
- **Bodies:** use the `character` criterion of the motion rubric when it's in this bundle, starting with "Read the rig first".

### `fidelity`: the game moment the brief asked for
The right action, character, genre and mood. "Heavy", "snappy", "anime", "horror" are visibly honoured.

### `readability`: can a player tell what's happening at a glance?
- The main action reads as a silhouette at gameplay distance, in one or two tiles.
- The player, enemies, hazards and pickups separate from the background by value, not only by hue.
- An attack shows where it comes from, where it goes and when it lands.

Red flags: limbs hidden in front of the torso at the key pose; effects covering the action they belong to; an enemy attack with no visible tell; a player who melts into the floor.

### `impact`: do actions land? (hits, landings, shots, pickups)
- The wind-up, the contact and the recovery are three different speeds.
- Contact is a clear moment: a short hold, then follow-through past it.
- The target reacts on the same frame: recoil, flash, knockback, debris.
- Bigger hits get visibly more of everything than small ones.

Red flags: a strike that slows down before it touches; a swing that passes through the target; a victim who reacts late or not at all; the same shake and flash on every hit.

### `camera`: framing and movement
- The action stays in frame, and the camera doesn't clip through walls or the character.
- Shake is short and dies away. The player can still find their character during it.

Red flags: constant shake; a camera that swings against the action; a kill or landing that happens off screen.

### `hud`: interface over gameplay
- Health, ammo, timers and prompts read in a glance, over the brightest and the darkest scene shown.
- Text at a 1080p capture is about 18 px or taller for PC and 26 px or taller for a TV. Important text and symbols reach 4.5:1 contrast, or 3:1 when large.
- The centre of the screen stays clear, edges have a margin, and thumb controls don't cover the action on mobile.

Red flags: unbacked white text over sky; five panels with the same weight; labels only a developer would understand; default engine widgets next to styled ones.

### `vfx`: effects
- One bright focal shape says what the effect is; the rest is smaller, softer and dimmer.
- It starts on the contact frame, peaks fast and fades out. Nothing pops off.
- Its direction and size match the action, including the area it really affects.

Red flags: a white additive blob; effects that arrive a few frames late; particles with hard square edges; everything glowing.

### `world`: the space in play
- The way forward, the interactive things and the danger stand out from the decoration.
- Doors, steps and props fit the character's size.
- Things touch the ground, and light and colour support the mood.

### `render`: technical quality
Steady frame rate, no flicker or z-fighting, no missing (magenta, checker, plain grey) materials, no objects or limbs clipping where a player would notice, no editor gizmos or debug text left in the shot.

## Slop checklist: game

Same rules as the other media: a row counts only when it's visible, the brief didn't ask for it, and it's a default rather than a choice. File each hit with `pattern` set to the row's id, and name the element and the time in `at`.

| id | The tell | Not slop when | Criterion · severity |
|---|---|---|---|
| `G1` | **Puppet motion:** every body part starts and stops on the same frame, with no lead and no drag, so the body moves as one stiff piece | A robot, a statue, a deliberately stepped style | impact · major on a main action, else minor |
| `G2` | **Hit without a hit:** an attack plays with no hold, no reaction from the target and no effect at contact | A deliberate miss or whiff, or the brief asks for the body animation alone | impact · major |
| `G3` | **Juice on everything:** the same shake, flash and particle burst on small and big events alike | A brief that asks for constant chaos | impact · minor, major if it hides the action |
| `G4` | **Default engine look:** untouched default materials, sky, font or buttons sitting in finished-looking work | A greybox or prototype the brief asks for | world · major if it's most of the screen, else minor |
| `G5` | **Neon sci-fi HUD:** thin cyan outlines, glowing corners and hex panels on a game whose theme is something else | A sci-fi game, or the brief asks for it | hud · minor |
| `G6` | **Scattered props:** objects spread evenly over a flat floor with no path, no grouping and no focal point | An open test map | world · major if it's the level, else minor |
| `G7` | **Clone crowd:** identical props, characters or idle loops side by side, in perfect sync | Soldiers on parade, a deliberate pattern | world · minor |
