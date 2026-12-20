# Craft: pages and UI

Read once per session, before building a page. It won't replace the critic; it just keeps round 1 from being a massacre.

## Start from the brief, not a template

1. **List the brief.** Every explicit ask, constraint and style word. Build that. Every unrequested section, stat or testimonial is a scope finding.
2. **Find the one idea.** Ask three questions about the subject, and write the answers down before any layout:
   - What does this thing *look* like in real life? Its materials, colours, textures, tools. (A ceramicist: glaze, clay, a kiln's heat. A plumber: a van, a phone, a neighbourhood map.)
   - What does it *do* or *show*? Lead with that. (A distro page shows the actual desktop. A portfolio leads with the work. A bakery shows today's bread and the hours.)
   - What would only *this* client say? One real detail beats ten adjectives: a street name, a price, an opening time, a name.
3. **Spend boldness once.** Pick one signature from those answers (a layout shaped by the product, a colour taken from the subject, one motion that mirrors what it does) and do everything else quietly right. One strong idea reads as designed; five read as noise.
4. **Use real content.** Plausible copy in the user's domain. No lorem, no invented stats, reviews or logos. If you don't have it, leave a clearly marked gap or ask.

Then skim the slop checklist at the end of [rubric-frontend.md](rubric-frontend.md): it's what the critic walks. Each row says when it isn't slop, so a convention doing its job is safe.

## What makes a page look good

Most "this looks nice" comes from rhythm and contrast, not decoration.

- **Tokens first.** One spacing scale (4, 8, 12, 16, 24, 32, 48, 64, 96), one type scale with a 1.2–1.333 ratio (14, 16, 18, 22, 28, 36, 48), colour roles, one radius, one shadow. Then use only those.
- **Spacing:** equal gaps for equal relationships. Inside a component < between components < between sections.
- **Type:** body 16–18 px, line height 1.5–1.65 (headings 1.1–1.25), lines 45–90 characters, at most two families. A clear jump between headline and body (2× or more) gives the page a focal point.
- **Colour:** one brand colour, a neutral ramp, semantic colours. Text contrast ≥ 4.5:1 (3:1 for large text and UI). Design dark mode: lift surfaces, desaturate accents; don't invert.
- **Layout:** one grid; align to edges, don't centre everything. One entry point and one primary action per screen.
- **Responsive:** compose mobile on purpose (stack, reorder, resize type). Tap targets ≥ 44 px. No horizontal scroll. Check 390, 768 and 1440 wide.
- **States:** hover, `:focus-visible`, active, disabled; forms get error, empty and loading. Focus stays visible.
- **Details:** one icon set at one size and stroke; consistent radii and shadows; images with `aspect-ratio` and `object-fit`; no layout shift on load.

## Unslop without the opposite

Slop is a choice nobody made: the default that came out because nothing pushed back. The fix is choosing on purpose, not flipping to the opposite shape.

- **Keep conventions that do a job:** nav at the top, a plain primary button, a readable column. Breaking them is a cost, not a style.
- **Derive, don't invert.** "Not purple, so beige and a serif" is just the next default. Ask what the content suggests instead.
- **A common pattern that fits is fine.** Cards for equal items, a gradient because the brand has one: use it and execute it well.
- **Watch the over-correction traps** in `avoid.md` when unslop mode is on.
