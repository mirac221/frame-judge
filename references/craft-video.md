# Craft: video

Read once per session, before making or editing a clip. For anything animated inside it, also read [craft-motion.md](craft-motion.md).

## Delivery

**Format**
- Output what was asked: 16:9 at 1920×1080, or 9:16 at 1080×1920 for Shorts, Reels and TikTok.
- Constant frame rate, 24, 30 or 60.
- H.264 yuv420p with `-movflags +faststart` and even dimensions.

**Safe areas**
- Keep text inside about a 5% margin.
- In vertical video, keep text clear of the bottom ~20% and the right edge, where the platform's buttons and captions sit.

**Text on screen**
- Leave it up long enough to read twice: roughly 3 words per second, plus a beat, and at least 1.5 s.
- Give it a backing (a shadow, a box or a darkened area) over busy footage.

**Pacing**
- For social video, the hook lands in the first 1–2 s.
- Vary the shot lengths, and cut on action or on a beat.
- Hold the end card for at least 1 s.

**Transitions:** pick one or two styles and keep them. A straight cut is the default; cross-dissolves and whips need a reason.

**Audio loudness** (if there's audio):
| Destination | Target |
|---|---|
| Streaming and social | ≈ -14 LUFS integrated |
| Broadcast (EBU R128) | -23 LUFS |

Check it with `video-frames.mjs`; it reports integrated loudness.

**Clean edges:** no black flash frame at the start, and no cut-off last frame. Check `black_segments` and the last tile of the contact sheet.

## HTML that renders to video

- **Make the timeline deterministic.** Drive everything from one `t`: CSS keyframes, WAAPI, a rAF loop that reads `performance.now()`, or a `window.frameJudgeSeek(ms)` that draws frame N. Avoid `Math.random()` unless it's seeded.
- **Set the canvas exactly.** Use `html, body { margin: 0; overflow: hidden }` and a stage at exactly the output size (for example 1920×1080). Capture with `--viewports 1920x1080`.
- **Wait for assets.** Preload fonts and images before t=0. Fonts loading mid-animation cause a visible pop.
