---
name: frame-judge
description: Command-only. Runs only when the user invokes it by name (/frame-judge, $frame-judge, @frame-judge, or "use frame-judge"). Never load it on your own for ordinary visual work. When invoked, you build or fix anything people look at (frontend, animation, video, game, 3D, logo, poster, slides, chart), render it, capture screenshots and frame sheets, and a separate code-blind critic subagent judges only the pixels against the user's original words, checking every ask in the request, with evidence for every finding, inside a capped revise loop. Works in Claude Code, Cursor, Codex, ChatGPT, Antigravity and Claude apps.
license: Apache-2.0
compatibility: "Needs Node 18+ and ffmpeg. Page capture uses Playwright, or with Node 22+ an installed Chrome, Edge or Chromium (no install). Critic: a fresh subagent (Claude Code, Cursor, Codex, ChatGPT desktop, Antigravity) or a sandboxed claude / agy process. Chat apps (claude.ai, ChatGPT web) use relay mode."
metadata:
  version: "1.1.0"
---

# frame-judge

You don't get to grade your own visual work. You build it and render it; a separate critic judges what actually came out on screen against what the user actually asked for. The critic never sees your code, your reasoning or your opinion. Until it passes the work, or the round cap hits, you don't call it done, polished, smooth or beautiful.

Why: the model that wrote the code reads its intent into the output. It "sees" the walk cycle it meant to write, not the one that renders.

`<skill>` is this file's folder (in Claude Code: `${CLAUDE_SKILL_DIR}`). Scripts are plain Node with no install step and keep state in `.frame-judge/`.

## Before you start

```bash
node <skill>/scripts/judge.mjs doctor
```
It prints your app, what can capture pages, whether ffmpeg is there, and which critic runners exist. Then read **only your app's section** of [references/platforms.md](references/platforms.md).

## The loop

| Step | What | Who |
|---|---|---|
| 0 | Lock the user's request, verbatim; ask the setup questions | you, the user |
| 1 | Read the craft guide for your medium, then build | you |
| 2 | Render and capture | scripts |
| 3 | Mechanical self-check | you |
| 4 | Bundle a code-free review packet | script |
| 5 | Critic reviews the bundle | a fresh critic |
| 6 | Gate validates the review and decides | script |
| 7 | Answer every must-fix finding, then back to step 2 | you |
| 8 | Report the critic's verdict, not your opinion | you |

Default cap: 3 critic rounds.

## 0. Lock the brief and ask once

```bash
node <skill>/scripts/judge.mjs init --brief-file request.txt --kind frontend,motion
```
- **Verbatim.** Save the user's message as written, typos and all (`--brief "..."` inline, `--brief-file -` for stdin). Later clarifications go in with `judge.mjs brief --add "<their exact words>"`. Your own assumptions never go in.
- `--ref mock.png` (repeatable) for reference images the user gave. `--kind`, one or several:

  | Kind | For |
  |---|---|
  | `frontend` | pages and UI |
  | `motion` | animation, characters included |
  | `video` | edited clips |
  | `game` | gameplay, combat, HUD, effects, levels, in any engine. Add `motion` for a character animation, `frontend` for a menu |
  | `3d` | models, props, environments, renders |
  | `graphic` | logos, icons, posters, thumbnails, slides, charts, documents, illustrations |

  Pages, animations and clips are auto-detected. **Games, 3D and graphics are not: set the kind.** Something that fits none of them still works: pick the closest.
- `--bar` 1–5, default 3: every scored criterion must reach "acceptable". Use `--bar 4` when the user asks for production quality, "polished" or "professional". Change it later with `judge.mjs set bar N`.
- `judge.mjs status` prints where you are; the ledger survives context compaction.

Then ask the user, **once and together** (AskUserQuestion on Claude Code, one chat message elsewhere), skipping what they already answered:
1. "Do you want it unsloppy? (experimental: may decrease quality and will spend more tokens)". If yes, follow "Unslop mode" in [references/modes.md](references/modes.md).
2. Only when the design is open (a landing page, a hero, "make it look good") and there's no reference or existing work: "Want me to build 2 or 3 different directions first and have a blind critic pick the strongest? (more tokens, usually a better starting point)". If yes, follow "Directions first" in [references/modes.md](references/modes.md).
3. Only where your app lets you pick the critic's model: which model. Sonnet (balanced, recommended), Opus (sharpest eye, most quota), Haiku (cheapest, misses subtle issues), or the same as you. Save it with `judge.mjs set critic-model <alias>`. Be straight: a weaker critic invents more defects and misses subtle ones. Per-app syntax is in platforms.md.

## 1. Build

Read the guide for your medium first, once per session. It teaches what the critic checks, and how to get a distinctive idea out of the brief instead of a template:
- pages and UI: [references/craft-page.md](references/craft-page.md)
- animation, on a page or not: [references/craft-motion.md](references/craft-motion.md)
- video: [references/craft-video.md](references/craft-video.md)
- games: [references/craft-game.md](references/craft-game.md)
- 3D: [references/craft-3d.md](references/craft-3d.md)
- logos, posters, slides, charts and other stills: [references/craft-graphic.md](references/craft-graphic.md)

If a skill for the exact tool or engine is installed (Roblox, Blender, Remotion…), use it to build, and this guide for the look.

For anything animated, make time an explicit input (a seekable timeline or a `window.frameJudgeSeek(ms)` hook), so capture is frame-exact.

## 2. Render and capture

Details and options: [references/capture.md](references/capture.md).
```bash
node <skill>/scripts/capture-page.mjs http://localhost:5173 --out .frame-judge/cap/page
node <skill>/scripts/capture-page.mjs scene.html --out .frame-judge/cap/anim --animate 3000 --fps 30 --selector "#hero"
node <skill>/scripts/video-frames.mjs .frame-judge/cap/anim/animation.mp4 --out .frame-judge/cap/anim-views --as motion
```
- **Pages:** desktop, tablet and mobile, screen by screen. `--actions states.json` for hover, menu and error states; `--color-scheme dark`; `--reduced-motion`. Each screen is audited for low contrast, small tap targets, clipped text and overflow; hits get an `audit-*` overlay, and their selectors are in `capture.json` under `builder_only.audit`.
- **Animation:** frame-exact, encoded to MP4, with motion paths and speed curves for the moving elements, and numbers per element (easing shape, duration, overshoot, wind-up, whether it stops dead) plus `choreography` for the whole screen.
- **Games and 3D:** capture the running game or the render from the player's view plus a side view, then cut clips with `--as game` or `--as 3d`. Which tool per engine, and what to shoot: "Games and engines" in capture.md.
- **Stills:** pass the image files straight to `bundle`, with a small-size version when it'll be seen small.
- **Video:** contact sheet, filmstrips (12 fps samples plus every frame around detected jumps or stalls), motion trails, and duration, fps, black and frozen segments.

Capture everything the user will experience: every viewport, the states that matter, the whole animation, every side of a model. Leaving out the ugly parts is exactly the cheating this skill exists to stop.

## 3. Mechanical self-check

Before spending a critic round, fix the binary stuff: it renders; no blank or black frames; nothing in `builder_only` (console errors, failed requests, unreachable screens); the right duration and size; `horizontal_overflow_px` and `broken_images` at zero; plain audit bugs (body text at 2:1, 18 px nav icons). For animation, check the motion numbers against the feel you planned in the craft guide. That's the whole list: you don't get to decide it looks good and skip the critic.

## 4. Bundle

```bash
node <skill>/scripts/judge.mjs bundle .frame-judge/cap/page .frame-judge/cap/anim .frame-judge/cap/anim-views
```
It writes `.frame-judge/round-N/bundle/`: images only, plus the brief (code stripped), the rubrics with their slop checklists, `CRITIC.md`, a manifest, and from round 2 the open findings (without your "fixed" claims) with before frames and close-ups. It won't open a round while must-fix findings are unanswered, or past the cap. Aim for 20 images or fewer per round; `--slices 3` trims long pages.

## 5. Run the critic

A **fresh** critic every round. Send it the message `bundle` printed, and nothing else:

> You are the frame critic. Your bundle is `<abs path>`. Read `<abs path>/CRITIC.md` and follow it exactly. Open nothing outside that folder. Reply with the review JSON only.

**Add nothing** (no summary, no "focus on the header", no "I fixed the legs"), and **never fork**: a fork inherits your context, code included. Take the first runner the doctor found:

1. **The sandbox** (`claude` or `agy` CLI): `node <skill>/scripts/critic-sandbox.mjs --model <model>`. It runs the critic as a separate process on a private copy, records its real reads, saves and gates the review. **Skip step 6.** `--runner claude` enforces code-blindness; `--runner agy` verifies it afterwards.
2. **The installed critic agent** as a subagent (`frame-judge:frame-critic` as a Claude Code plugin, `frame_critic` in Codex).
3. **A general-purpose subagent** with the same message.

With 2 and 3, save the reply untouched to `.frame-judge/round-N/review.json`. Code-blindness then rests on the critic's instructions; outside Claude Code nothing checks it, so say so in your report. Nothing works? See "When the platform can't do it" in [references/modes.md](references/modes.md).

## 6. Gate

```bash
node <skill>/scripts/judge.mjs gate --review .frame-judge/round-N/review.json --reviewer subagent --transcript auto
```
`--transcript auto` only on Claude Code: it counts the images the critic really opened and voids a review that read outside its bundle. The gate throws out findings without real evidence, checks every ask in the brief was settled, turns any criterion scored below the bar into a must-fix **lift**, prints the **slop tells** it found by checklist row (`P` pages, `M` motion, `V` video, `G` game, `D` 3D, `S` stills), draws each boxed finding in `round-N/annotated/` (look before you fix), and lists `not_visual` asks for you to check yourself. Then it prints one decision:

| Decision | You |
|---|---|
| `PASS` | Report (step 8) |
| `SELF_PASS` | Report, and say it wasn't independent |
| `REVISE` | Step 7, then a new round |
| `RETHINK` | Tell the user before rebuilding |
| `STOP_MAX_ROUNDS` / `STOP_PLATEAU` | Report what's open, ask whether to continue |
| `RERUN_CRITIC` | Run a fresh critic on the same bundle |
| `STOP_CRITIC_UNRELIABLE` | Suggest a stronger critic model or a fallback |

## 7. Revise

Answer every must-fix by ID, blockers first:
```bash
node <skill>/scripts/judge.mjs respond R1-F2 fixed "contact foot planted for 4 frames"
node <skill>/scripts/judge.mjs respond R1-F4 disputed "gutters are equal" --evidence crop.png
node <skill>/scripts/judge.mjs respond R1-F6 wont-fix "user asked for this gradient" --quote "purple to blue gradient"
```
- `disputed` needs **visual** evidence; the next critic rules on it. `wont-fix` needs a verbatim quote from the brief.
- **Fix causes, not captures.** Never crop out the broken footer, drop a viewport or trim the clip.
- Verify items and critic requests: `judge.mjs requests` turns them into capture commands (`--run` runs them).
- Lifts: apply the critic's elevate change, not a token tweak. Don't regress what it listed under `keep`.

Then recapture **everything**, because fixes break other things, and bundle, critic, gate again.

## 8. Report

Lead with the verdict; `judge.mjs status` prints the block (verdict, asks met, scores, gut reaction, fixed, open, disputed).
- If it didn't pass, say so first and list what's open.
- Never call your own output great, smooth, polished, clean or pixel-perfect. Quote the critic.
- For each "Not visual" ask, say how you checked it, or that you didn't.
- Say so if the review wasn't independent, or ran on a different model than the user chose.

## Files

| File | When |
|---|---|
| `references/craft-page.md`, `craft-motion.md`, `craft-video.md`, `craft-game.md`, `craft-3d.md`, `craft-graphic.md` | Before building, the one for your medium |
| `references/capture.md` | Capture options, states files, games and engines, HTML to video, ffmpeg |
| `references/platforms.md` | Spawning the critic per app |
| `references/modes.md` | Unslop mode, the blind pick, fallbacks |
| `references/critic-brief.md`, `rubric-*.md`, `review.schema.json` | The critic's instructions, criteria and output. Copied into bundles; the gate checks they weren't edited. |
| `references/scout-brief.md`, `model-scout-brief.md`, `pick-brief.md` | Read by the scouts and the pick critic themselves |
| `scripts/` | `judge.mjs` (doctor, init, brief, set, scout, avoid, pick, pick-gate, bundle, gate, requests, respond, status), capture, the sandboxed critic, install |
| `bench/run.mjs` (repo only) | Seeded-defect benchmark through the real pipeline |
