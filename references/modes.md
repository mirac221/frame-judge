# Optional modes and fallbacks

Read only the part you need: unslop mode if the user said yes to it, the blind pick if they wanted directions, fallbacks if no critic runner works.

## Unslop mode

1. `judge.mjs set unslop on`, then `judge.mjs scout --builder-model <the model you run on>` (its id if you know it, else `unknown`). It prints two messages, one per scout. Both are fresh subagents with web search:
   - the **slop scout** finds how AIs in general get this kind of request wrong;
   - the **model scout** finds what *your* model tends to make for it, compares it with other models, picks the habits that matter for this brief, and lists the **over-correction traps** (what "avoiding AI slop" usually turns into).
2. Send each scout its message and nothing else, in parallel if you can. Same rules as the critic: fresh agents, no fork, nothing added. Use the critic's model if one is set.
3. Save each reply to its own file, then `judge.mjs avoid --file <slop reply> --file <model reply>`. It rejects lists without real sources, and a model list without over-correction traps. If one scout fails, save the other and add it later with another `avoid --file`.

No web search available: tell the user unslop can't run here, and carry on without it.

The list lands in `.frame-judge/avoid.md` and goes into every bundle. Before building, read it, then "Unslop without the opposite" in [craft-page.md](craft-page.md): design around each pattern instead of inverting it, keep conventions that do a job, and anything the user asked for beats the list. "Experimental" because steering away from defaults can push a build toward odd choices, and the scouts cost two extra runs with web searches.

## Directions first: the blind pick

The first idea anchors everything after it, so when the user said yes:

1. Build 2 or 3 **genuinely different** directions (layout, type, colour or motion concept; not one design in three colours), each in its own folder or file.
2. Capture each the same way, with fewer images than a full round: one viewport set (`--viewports desktop,mobile --slices 2`), or one motion capture each.
3. `judge.mjs pick --variant .frame-judge/cap/dir-a --variant .frame-judge/cap/dir-b [...]` builds a blind bundle: labels are shuffled and folder names never reach the critic.
4. Run the critic as in step 5 of SKILL.md, on the pick: `critic-sandbox.mjs --pick`, or a fresh subagent with the message `pick` printed. Gate with `judge.mjs pick-gate --review .frame-judge/pick/pick.json` (add `--transcript auto` on Claude Code).
5. Build on the winner, fold in its `carry_over` items, set the others aside. Then the normal loop starts at step 2. A `tie` goes to the user.

## When the platform can't do it

When there's no sandbox runner and no subagent, or the subagent can't run on the chosen model, use the first of these that works, and tell the user which:

1. **Subagent on the default model.** Say the platform can't choose per subagent.
2. **Another headless critic.** `codex exec` (or any CLI agent that can read images) started inside the bundle folder; gate with `--reviewer headless`. The command is in [platforms.md](platforms.md).
3. **Human relay** (also how chat apps such as claude.ai and ChatGPT Chat work). `bundle` also writes `packet.md`. The user pastes it and the images into a fresh chat with a vision model, then hands you the JSON. Gate with `--reviewer human`.
4. **Self-review**, last resort. Re-read nothing from the project and play the critic from the bundle alone. `gate --reviewer self` can only return `SELF_PASS`, and your report must say the work wasn't independently reviewed.
5. **No vision at all.** You can't judge visuals. Say so, hand over the captures, and let a human look.
