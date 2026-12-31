# Rubric: graphic (logos, icons, posters, thumbnails, social images, slides, charts, documents, illustrations)

One still image has to do the whole job. First work out from the brief **where it will be seen** and at what size, then judge it there: a thumbnail at thumb size, a logo at icon size, a slide from the back of a room. If no small-size view was captured and the brief implies one, add a `requests` entry for it.

### `fidelity`: what the brief asked for
The subject, format, aspect ratio, text and tone. Every word, name and number in the image matches the brief, letter by letter.

### `message`: does it land in two seconds?
One idea comes first. A stranger could say what it's about, or what the chart says, after a glance.

### `hierarchy`: reading order
First, second and third are clearly different in size, weight or contrast, and the eye moves through them in the right order.

Red flags: everything shouting; the date and place smaller than a decorative line; a chart title that names the axes but not the point.

### `composition`: placement and space
- Elements share edges or a clear axis, and spacing repeats.
- Margins are even, nothing important sits at a crop edge or under platform buttons.
- The empty space looks intended.

### `type`: lettering
- Readable at the size it will be seen, at most two families, sensible line breaks.
- No typos, garbled letters, stretched type, or text on a busy area without a backing.

### `color`: palette and contrast
A limited palette with one clear accent. Text and its background reach 4.5:1, or 3:1 when large. The image still works in greyscale.

### `mark`: logos and icons only
- Recognisable at 16 to 32 px, in one colour, on light and on dark.
- Line weights, corners and angles agree within the mark and across the set.

Red flags: hairlines that vanish when small; a detailed picture instead of a mark; an icon set that mixes outline and filled for no reason.

### `data`: charts and tables only
- The chart type fits the question, axes and units are labelled, bars start at zero.
- Values drawn match the values printed. Direct labels where there's room, instead of a legend to decode.

Red flags: 3D pies; a cut axis that exaggerates a difference; rainbow colours with no meaning; slices that don't add up.

### `craft`: finish
Clean edges and cut-outs, consistent style between elements, enough resolution, no artifacts.

## Slop checklist: graphic

Same rules as the other media: a row counts only when it's visible, the brief didn't ask for it, and it's a default rather than a choice. File each hit with `pattern` set to the row's id, and name the element in `at`.

| id | The tell | Not slop when | Criterion · severity |
|---|---|---|---|
| `S1` | **Broken lettering:** misspelled, invented or melted words and symbols | An alien or decorative script the brief asks for | type · blocker on the main text, else major |
| `S2` | **Generic symbol:** a swoosh, globe, lightbulb, hexagon or abstract gradient blob that could belong to any company | The brief asks for that symbol, or the business is literally that | mark · major |
| `S3` | **Glow for drama:** neon rims, lens flares, particles and purple-to-blue haze standing in for an idea | The brief asks for that look | color · minor, major if it's the main impression |
| `S4` | **Everything centred, everything big:** a stack of centred lines at similar sizes | A formal invitation or a one-line poster | hierarchy · major |
| `S5` | **Bullet-wall slide:** a title and five or more full sentences, or three identical icon cards on slide after slide | A handout meant to be read | message · major |
| `S6` | **Decorated chart:** gradients, shadows, icons and a legend around numbers that needed one plain line or a few bars | An infographic where the picture carries meaning | data · minor |
