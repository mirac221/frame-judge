# Capture: getting pixels the critic can judge

## No Playwright? Use the browser you have

`capture-page.mjs` needs no install when Playwright is missing. With Node 22+, it drives the Chrome, Edge, Chromium or Brave already on the machine over the DevTools protocol (`scripts/cdp.mjs`): viewports, device pixel ratio, mobile and touch emulation, color scheme, reduced motion, the actions file, element crops, console and network errors, and frame-exact animation with a fake clock. `--cdp` forces it even when Playwright is installed, `--browser <path>` picks the browser, and `FRAME_JUDGE_BROWSER` sets a default. Tested on Windows 11 with Chrome. Playwright is still the better-tested path, and `--channel` only applies to it.

## Setup

**ffmpeg and ffprobe** must be on PATH. They're used for every video view and for encoding animations.

**Playwright** is only for `capture-page.mjs`. The script looks for `playwright`, `playwright-core` or `@playwright/test` in three places: the project you run it from, the skill folder, and the global npm root. To point at a specific install, set `FRAME_JUDGE_PLAYWRIGHT=/path/to/node_modules/playwright`. If none is installed, first try the zero-install path above. Install Playwright only if that fails or the user wants it, and ask before adding a dependency. Either option works:
- `npm i -D playwright`, then `npx playwright install chromium`.
- `npm i -D playwright-core`, then pass `--channel chrome` or `--channel msedge` to use a browser that's already installed. Nothing extra gets downloaded.

If launching the bundled Chromium fails, the script falls back to the installed Chrome, then Edge.

## Pages and UI: `capture-page.mjs`

```bash
node <skill>/scripts/capture-page.mjs <url|file.html> --out <dir> [options]
```

| Option | Default | What |
|---|---|---|
| `--viewports` | `desktop,tablet,mobile` | Presets (`desktop` 1440×900, `laptop` 1280×800, `tablet` 768×1024, `mobile` 390×844@2x) or `WIDTHxHEIGHT[@DPR]` |
| `--slices N` | `6` | Max screens captured per viewport, scrolling down the page. The manifest records the screens that weren't captured. |
| `--actions file.json` | none | Interaction states (see below) |
| `--color-scheme dark` | `light` | Also `no-preference`. `--dark` is shorthand. |
| `--reduced-motion` | off | Emulates `prefers-reduced-motion: reduce` |
| `--wait ms` | `500` | Extra settle time after load |
| `--live-animations` | off | By default, screenshots fast-forward finite CSS animations and transitions to their end state, so layout is judged settled. This flag keeps them running. |
| `--channel chrome\|msedge` | bundled | Use an installed browser |
| `--dpr N` | per preset | Override the device pixel ratio for every viewport |
| `--no-audit` | audit on | Skip the automatic checks below |
| `--zoom "VP@Y:x,y,w,h"` | none | Instead of normal screens, re-render one region at `--zoom-dpr` (default 3): viewport `VP` (a preset or `WxH`), scrolled to `Y`, box in fractions of the screen. Repeatable. `judge.mjs requests` writes these from the critic's boxed requests. |

The output dir gets one PNG per artifact plus `capture.json`. That file holds artifact ids, mechanical descriptions and measurements (`page_height_px`, `screens`, `horizontal_overflow_px`, `broken_images`, `audit`, and `unreachable_screens` when the page couldn't be scrolled that far). It also has a `builder_only` block with console errors, page errors, failed requests, and the audit hits with their selectors. Those are for you, and the bundle never copies them.

Slicing and overflow use the emulated screen size. On a mobile viewport, content wider than the screen makes Chrome widen and lengthen the layout viewport; the overflow is then reported in `horizontal_overflow_px`, and screens the page can't scroll to are reported instead of silently skipped.

### The audit

On every captured screen, the page itself is checked:

| Check | Rule | Overlay color |
|---|---|---|
| Text contrast | WCAG AA: 4.5:1, or 3:1 for text ≥ 24 px (≥ 18.66 px bold). Measured against what is painted behind the text; text over images, gradients, video or canvas is skipped, not guessed. | red, ratio shown |
| Touch targets | Touch viewports only: links, buttons and inputs under 44×44 px. Links inside a sentence are exempt (WCAG 2.5.8). | orange, size shown |
| Cut-off text | Text that runs past an ancestor that clips its overflow, or is truncated with an ellipsis | magenta |
| Past the edge | The outermost element sticking out past the right edge of the screen | blue, overshoot shown |

Screens with hits get an `audit-<id>.png` overlay (up to 3 per viewport); counts cover every screen. The overlay is labelled as an overlay, so the critic won't mistake it for the design.

### Actions file (states)

The steps run in order, on every viewport unless a step has `only`. Add `shot` to screenshot after a step; `clip` (a selector) crops that shot to one element, which is useful for verify requests.

```json
[
  { "do": "click", "selector": "button[aria-label='Menu']", "wait": 400, "shot": "menu-open", "only": ["mobile"] },
  { "do": "press", "key": "Escape" },
  { "do": "hover", "selector": ".plan-card >> nth=1", "shot": "plan-hover", "only": ["desktop"] },
  { "do": "focus", "selector": "input[type=email]", "shot": "email-focus", "clip": "form" },
  { "do": "fill", "selector": "input[type=email]", "text": "not-an-email" },
  { "do": "click", "selector": "button[type=submit]", "wait": 300, "shot": "form-error" },
  { "do": "scroll", "selector": "#pricing", "shot": "pricing" },
  { "do": "reload" },
  { "do": "shot", "selector": "footer", "shot": "footer-zoom" }
]
```

- **Steps (`do`):** `hover`, `click`, `focus`, `fill`, `press` (`key`, with an optional `selector`), `scroll` (`selector` or `y`), `wait` (`ms`), `reload`, `shot`.
- **Labels:** state ids come out as `<viewport>-<shot>`. The critic sees the `label` text if you give one, or the shot name otherwise. It never sees selectors, because those are implementation.

## Frame-exact animation: `--animate`

```bash
node <skill>/scripts/capture-page.mjs scene.html --out <dir> --animate 3000 --fps 30 [--viewports 1920x1080] [--selector "#hero" --pad 32] [--encode out.mp4]
```

How it works:
1. Playwright's fake clock is installed before load. `Date`, `performance.now`, timers and `requestAnimationFrame` advance only when the script says so, so JS, canvas, GSAP, three.js and Lottie render exactly frame N.
2. Every CSS animation and transition (and any Web Animations API animation) is paused and seeked to the frame's time.
3. If the page defines `window.frameJudgeSeek(ms)`, that hook is called instead of the Web Animations seek. Your page owns its timeline then, so seek everything yourself. This is the most reliable route for animations you write.
4. Frames land in `<dir>/frames/` and get encoded to `<dir>/animation.mp4` (H.264, yuv420p, CRF 16). Use `--encode path.mp4` to choose the file.
5. Then cut views for the critic: `video-frames.mjs <dir>/animation.mp4 --out <dir>/views --as motion`.

6. **Motion tracking** (`--track`, default `auto`): after each frame, the box, opacity and visibility of up to 400 elements (inside `--selector`, or the whole page) are measured. The ones that really move, fade or resize are kept, up to 4. Children that just ride along with a moving parent are merged into it. Each gets a letter, and you get:
   - `motion-paths.png`: the last frame, faded, with each path drawn as one dot per frame and a ring every 500 ms. Dot spacing is timing.
   - `motion-curves.png`: distance from the start, speed, opacity and scale over time, per element.
   - `measurements.animation.tracks`: path length, peak speed, `constant_speed_share` (near 1 means linear), `jumps_at_ms` (single-frame leaps), opacity and scale ranges.
   - `builder_only.tracks`: which selector each letter is.

   `--track "#robot,.leg-left"` tracks exactly those; `--track none` turns it off. Canvas, WebGL and video content isn't tracked.

Notes:
- **`--selector`** fixes a clip around the element's box at t=0, plus `--pad` pixels, so every frame is the same size. Make the pad big enough for the element's motion.
- **`--no-clock`** helps if the page misbehaves under the fake clock. CSS motion stays frame-exact; JS motion then runs in real time and `capture_timing` becomes `approximate`.
- **Not controlled:** `<video>` elements, animated GIFs, timers inside Web Workers, and scroll-driven CSS animations. Capture those with scroll actions or a real recording.
- **Duration:** capture the whole thing, loops included. Make it at least one full cycle plus a few frames, so the critic can see the seam.

## Games and engines

The critic needs what the player sees, so capture the running game, not the editor. Use the engine's own capture where there is one:

| Engine | Stills | Clips |
|---|---|---|
| Browser game (three.js, Phaser, Babylon) | `capture-page.mjs --actions` | `capture-page.mjs --animate`, or a screen recording if it needs real input |
| Roblox Studio | Studio MCP `screen_capture` | Studio MCP `video_capture` in a playtest: it returns the file's path |
| Godot 4 | a screenshot from the running game | `godot --path <project> --write-movie out.avi` |
| Unity, Unreal | the engine's screenshot tool | Unity Recorder, Unreal's Movie Render Queue |
| Blender | render the camera views | render a turntable |
| Anything else | OS screenshot | OBS, or ffmpeg (`ddagrab` on Windows, `avfoundation` on macOS, `x11grab` on Linux/X11) |

Screen recording captures whatever is on the screen: ask the user first, and record only the game window or region.

**What to capture**
- **An action** (attack, jump, emote, reload): a clip from the gameplay camera, repeated two or three times, and a clip or stills from the side.
- **A loop** (idle, walk, run): at least two full cycles.
- **HUD and menus:** stills over the brightest and the darkest scene, on a phone-sized view too if it ships there.
- **A level:** the first view a player gets, two more along the route, and one from above.
- **A 3D model:** front, back, both sides, three-quarter, and the real viewing distance.

Then cut views for the critic. Fast actions need every frame:
```bash
node <skill>/scripts/video-frames.mjs punch.mp4 --out .frame-judge/cap/punch --as game --motion 0.4-1.4 --motion-fps source
```
`--as game` brings the game and motion rubrics; `--as 3d` is for turntables.

## Stills you already have

`bundle` takes image files directly: `judge.mjs bundle logo.png logo-32.png`. The file name becomes the artifact id, so name what it is (`logo-32px`, `side-contact`), never how good it is. Auto-detect can't tell a poster or a 3D render from a page, so set the kind yourself: `init --kind graphic`, `--kind 3d`, `--kind game`, or a mix such as `game,frontend` for a game menu.

## HTML to video

The same pipeline renders videos:
1. Build the scene as a function of time: CSS keyframes, WAAPI, a rAF loop, or a `frameJudgeSeek(ms)` that draws frame N.
2. Render it:
   ```bash
   node <skill>/scripts/capture-page.mjs scene.html --out .frame-judge/cap/render --animate 8000 --fps 30 --viewports 1920x1080 --encode out/final.mp4
   ```
   Use `--viewports 1080x1920` for vertical.
3. Add audio afterwards: `ffmpeg -i out/final.mp4 -i music.mp3 -c:v copy -c:a aac -shortest out/final-audio.mp4`.

For Remotion or any other renderer, render with its own CLI, then run `video-frames.mjs` on the result.

## Videos: `video-frames.mjs`

```bash
node <skill>/scripts/video-frames.mjs <video> --out <dir> [options]
```

| Option | Default | What |
|---|---|---|
| `--as video\|motion\|game\|3d` | `video` | Picks the rubric kind hint (`game` adds motion too), and the default keyframe count (4, or 2 for motion) |
| `--overview N` | `16` | Tiles in the contact sheet; `0` skips it |
| `--keyframes N` | 4 / 2 | Full-resolution single frames, long edge capped at 1568 px |
| `--motion a-b` | whole clip if ≤ 6 s | Window in seconds to cut into filmstrips plus a motion trail. Repeatable. |
| `--motion-fps N` | `12` | Filmstrip sample rate, capped at the source fps. `source` shows every frame. At 12 fps from a 30 fps clip, 3 frames in 5 are skipped, so a one-frame glitch can fall between tiles. |
| `--events N` | `2` | Scans every source frame for sudden jumps (pops, teleports) and stalls (dropped or repeated frames), and adds a full-rate `dense-N` strip around each, up to N. `0` turns it off. Detected events are listed in `motion_events`. |
| `--cols N` / `--rows N` | `4` / `3` | Filmstrip grid: 12 frames per image |
| `--width px` | `1536` | Sheet width |
| `--diffs` | off | Also writes frame-difference strips: bright means it changed. Good for flicker and jitter. |
| `--no-detect` | off | Skips the black, freeze and scene-change detection pass |
| `--no-labels` | off | No burned-in timestamps. The manifest still maps tiles to times. |

What the measurements contain: duration, fps, size, frame count, codec, audio (presence, integrated loudness, silences), `black_segments`, `freeze_segments`, `scene_changes_s`.

**Labels:** timestamps are burned in with ffmpeg `drawtext`, using a system font it finds (Consolas or Arial on Windows, Menlo on macOS, DejaVu or Liberation on Linux). To choose one, set `FRAME_JUDGE_FONT=/path/font.ttf`. If drawtext fails, the script carries on without labels.

## Image budget

Claude bills an image at about ⌈w/28⌉ × ⌈h/28⌉ tokens:

| Image | Tokens |
|---|---|
| 1440×900 | ~1.7k |
| 1536-wide sheet | ~2–3k |

Claude 4.7-and-later models take up to a 2576 px long edge natively; older ones downscale past 1568 px. Requests with more than 20 images get stricter per-image limits. Other vendors differ, but the advice is the same:
- Keep each round at about 20 images or fewer.
- Prefer sheets and strips over loose frames.
- Slice tall pages rather than sending them full-length.
- For a `verify` item, send a tight crop, not another full screen.

## Hand-rolled views

`video-frames.mjs` does these for you. Use them when you need something custom.

```bash
# contact sheet, 2 fps, 4x4
ffmpeg -i in.mp4 -vf "fps=2,scale=376:-2,tile=4x4:padding=6:margin=6:color=white" -frames:v 1 sheet.png
# motion trail of 1.0–2.0 s
ffmpeg -ss 1 -t 1 -i in.mp4 -vf "fps=8,tmix=frames=8" -update 1 trail.png
# zoomed crop for a verify item (crop=w:h:x:y)
ffmpeg -ss 2.5 -i in.mp4 -frames:v 1 -vf "crop=400:300:800:600,scale=1200:-2:flags=neighbor" zoom.png
# delivery encode
ffmpeg -i in.mov -c:v libx264 -pix_fmt yuv420p -crf 18 -preset slow -movflags +faststart -vf "pad=ceil(iw/2)*2:ceil(ih/2)*2" out.mp4
```
