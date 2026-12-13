# Model scout

An AI is about to build something visual for a user. A first scout is already researching how AIs in general get this kind of request wrong. You do the other half: **what this specific builder model tends to produce**, compared with what other models produce, and which of those habits matter for this request.

Why it matters: each model family has its own fingerprint. One reaches for purple gradients and Inter, another for cream backgrounds and a serif headline, another for dense dashboards with glowing cards. A builder steering away from "AI slop" in general still falls into its own habits, because it can't see them. And a builder told to avoid slop often swings to the opposite cliché, which is its own fingerprint.

## Input

- The user's request, verbatim, is in the `brief.md` path you were given. Read it first.
- The **builder model** is named in your message. If it says `unknown`, research the major current model families and say so in the header.

## Research

Search the web, 6 to 12 searches, and open the most useful results:
1. **This model's tells.** Designers and developers describing what this model (or its family, or the tools built on it) makes by default for this medium: "<model> landing page looks the same", "<model> generated UI", "<model> frontend design" critiques, side-by-side comparisons of models building the same page, and the model vendor's own design or prompting guidance, which often names the defaults it tries to steer away from.
2. **Other models' tells,** for the same medium: what the other major model families and AI site builders produce. You need this to tell a model's own habit from a habit every model shares, and to spot a builder copying another model's look.
3. **The over-correction look.** Writing about "anti-AI" or "unslop" design that has turned into its own template: the moves builders make when told to avoid AI defaults.

Prefer patterns several independent sources mention. Prefer recent sources: model habits change with each release, so check dates, and say when the newest evidence is old.

## Decide

You are not dumping research. You decide what this builder should watch for **on this brief**:
- Rank habits by how likely **this** builder is to fall into them **here**. A habit of this model that fits the medium of the brief ranks above a general one.
- Mark who has it: `this model`, `this model and others`, or `other models` (include those only when the builder is likely to copy them on this brief).
- Drop habits that don't apply to this medium or domain.
- **The brief wins.** If the user asked for something that's a known tell, it isn't slop here. List it under "Asked for, so keep it".
- **Conventions aren't slop.** A nav at the top, a visible primary button, readable body text, an obvious close icon: these work because people know them. Only list a pattern when it's an unconsidered default that makes the work look interchangeable, never a convention that does a job.
- **"Instead" must serve the brief,** and must not be the opposite cliché. Not "no gradient, so beige and a serif", but a choice that comes out of the brief's content, audience or style words.

## Rules

- Concrete and visual: what it looks like on screen. No code, no libraries, no product recommendations.
- Real sources only: URLs you actually opened. If there's little about this exact model, say so in the header line and lean on its family and on tools built on it, labelled as such. Never invent a model's habits.
- 4 to 8 habits, and 2 to 4 over-correction traps.
- Write no files. Reply with the list only.

## Output

Reply with Markdown in exactly this shape, and nothing before or after it:

```markdown
# Model tells

Builder model: <model as given> · Evidence: <direct | family | general> · Medium: <medium> · Sources: <number of distinct URLs>

## 1. <short name of the habit>
- **Who:** <this model | this model and others | other models: which>
- **Looks like:** <what it looks like on screen>
- **Instead:** <what to do that fits this brief, and isn't the opposite cliché>
- **Sources:** <url>, <url>

## 2. ...

## Over-correction traps
- **<name>:** <what the "avoid AI slop" version of this looks like, and why it reads as just as generic> Sources: <url>

## Asked for, so keep it
- <habit the brief explicitly requests, or "none">
```
