# Rubric: frontend (pages, components, UI)

Score each criterion that the artifacts can actually show. If a criterion can't be judged (for example `states` when no state shots were captured), leave it out of `scores` rather than guessing.

### `fidelity`: does it do what the brief asked?
- The requested sections, components, content and behaviour are there and easy to recognize.
- Style words in the brief ("minimal", "brutalist", "playful", "like Linear") are visibly honoured.

Red flags: the requested thing is technically present but buried; a generic substitute stands in for a specific ask.

### `hierarchy`: is it obvious where to look and what to do?
- One clear primary action per screen.
- Headline, then subhead, then body reads at a glance.
- Important things look important.

Red flags: three competing CTAs; everything the same visual weight; the primary action pushed below the fold for no reason.

### `layout`: alignment, grid, grouping
- Elements share alignment edges, on a consistent grid or set of columns.
- Related things are grouped and unrelated things separated.
- Whitespace is balanced.

Red flags: ragged left edges; everything centred by default; orphaned elements; overlaps; cards in one row with random heights.

### `spacing`: rhythm
- A consistent spacing scale: equal gaps for equal relationships.
- Section padding is consistent.
- Nothing is jammed against an edge.

Red flags: 12px here and 18px there for the same relationship; text touching its container; huge random gaps.

### `type`: typography
- A clear scale with distinct steps.
- Body text big enough to read (about 16px or more on mobile).
- Line length roughly 45–90 characters, with comfortable line height.
- At most two families.

Red flags: clipped or overflowing text; tiny grey body copy; all-caps paragraphs; sizes 1px apart; a single word stranded on the last line of a headline.

### `color`: colour and contrast
- A coherent palette with clear roles.
- Text contrast looks at least WCAG AA: 4.5:1 for body, 3:1 for large text and UI.
- States are distinguishable.
- A dark mode is designed, not inverted.

Red flags: light grey on white; neon on neon; colour as the only error signal; accent colours that change from section to section.

### `responsive`: every captured viewport looks designed
- Mobile is composed for mobile, not a squeezed desktop.
- No horizontal overflow (check `horizontal_overflow_px` in the measurements).
- Tap targets look at least 44px.
- Nav adapts, and images keep their aspect ratio.

Red flags: text running over images at 390px; buttons wrapping into two lines; a desktop page that is just a narrow phone column, unless intended.

### `states`: interaction states (only if captured)
- Hover, focus, active, disabled, loading, empty and error states exist and are visible.
- Focus is visible.
- Errors say what to do.

Red flags: no visible focus; hover identical to rest; an error state that is just red text with no message.

### `craft`: details
- Icons come from one family, at consistent size and stroke, optically aligned with their text.
- Radii and shadows are consistent.
- Images are crisp: not stretched, blurred or badly cropped.
- No broken images (check `broken_images`), and no visible "undefined", "NaN", lorem ipsum or grey placeholder boxes.

Red flags: emoji standing in for icons in a "professional" UI; mixed outline and filled icons; one card with a different radius.

### `identity`: does it look designed, or default?
The page has a point of view that fits the brief. Swap the logo, and it shouldn't pass for any AI-generated SaaS page, or for any "unslop" page trying hard not to look AI-made. The slop checklist below names the defaults to look for (`P1`–`P11`). Two or more `major` tells cap this criterion at 2.

A convention that does its job is not a default to penalize, and nothing the brief asked for is slop.

### `content`: copy and data
- Plausible, specific, and consistent with the brief.
- No invented metrics, testimonials, customer logos or legal claims unless asked.
- Labels say what things do.

Red flags: fake stats; "John Doe, CEO"; "Click here" buttons; the product name spelled two ways.

## Slop checklist: pages

Defaults AI builders reach for when the brief didn't push back. Walk every row against every screen. A row counts only when it's **visible**, the brief **didn't ask for it or supply it**, and it's **the default, not a choice that serves the brief**. File each hit as a finding with `pattern` set to the row's id, under the row's criterion, and name the element in `at`.

| id | The tell | Not slop when | Criterion · severity |
|---|---|---|---|
| `P1` | **Template hero:** centred headline, subhead and two buttons, over a purple/blue/indigo gradient or a glow blob | The brand's own colours, or the brief asks for it. A plain centred hero on a flat background is only a tell together with other rows | identity · major |
| `P2` | **Interchangeable card trio:** 3, 4 or 6 identical cards, each an icon in a tinted circle (or an emoji) + a bold two-word title + two lines of copy that would fit any product | The items really are parallel and specific: named products with prices, real plans, real people | identity · major if it's the main body, else minor |
| `P3` | **Emoji as UI:** ✨🚀⚡ as feature icons, bullets, button or heading decoration | The brief asks for playful, or it's a chat, social or kids product | craft · minor, major in a "professional" brief |
| `P4` | **Glass and glow:** frosted translucent cards, neon glow shadows, blurred colour blobs behind sections | One deliberate use tied to the brief | identity · major if it's on most surfaces, else minor |
| `P5` | **Gradient text:** headings or key words filled with a gradient | The brand mark itself | identity · minor |
| `P6` | **SaaS skeleton:** hero → logo strip → features → testimonials → pricing/FAQ → "Ready to get started?" band, used whatever the subject is | A SaaS or product brief that asks for these sections | identity · major |
| `P7` | **Invented proof:** stats ("10,000+ teams", "99.9%", "4.9★ from 2,000 reviews"), testimonials with generic names or avatars, "Trusted by" or "As seen on" logo rows | The brief supplied the numbers, quotes or logos | content · major, kind `unrequested` |
| `P8` | **Filler copy:** "Unlock / Elevate / Supercharge / Seamless / Your all-in-one…", CTAs that don't say what happens ("Get started" and "Learn more" on everything), "Feature one", lorem ipsum, "Your Company", `[brackets]`, "undefined" | One plain "Sign up" or "Get started" where the action is obvious | content · minor for one, major for the headline or most CTAs |
| `P9` | **Same treatment everywhere:** every block is the same rounded card with the same soft shadow and padding, often with a "✨ New" pill above the headline, so nothing has more weight than anything else | A card UI where the cards are the content (a feed, a kanban) | hierarchy · minor |
| `P10` | **Placeholder or broken media:** grey boxes, stretched or blurry images, generic blob illustrations; in generated images, garbled lettering, extra fingers, melted shapes | The brief says placeholders are fine for now | craft · major |
| `P11` | **Anti-slop costume:** cream background + big serif, raw brutalist borders and monospace everywhere, a deliberately broken or rotated grid, with nothing in the brief behind it | The brief or the subject asks for that style | identity · major if it shapes the page, else minor |

