# Rubric: 3D (models, characters, props, environments, product renders)

Judge the form from every angle you were given. One flattering angle proves nothing: if only one side of a model was captured, add a `requests` entry for the others. Style is not a defect: low-poly, voxel and blocky models are judged on how well they do that style. You can't see polygon counts, topology or rigging unless a wireframe was captured, so don't claim them.

### `fidelity`: the thing the brief asked for
It's recognisably that object, character or place, with the parts, style and mood that were asked for. If there's a reference image, compare proportions with it part by part.

### `form`: silhouette and proportions
- The outline alone tells you what it is.
- Big shapes, medium shapes and small details are clearly different sizes.
- Proportions are believable, or exaggerated on purpose and consistently.

Red flags: a blob with detail painted on; parts that merge where they should be separate (fingers, legs, straps); a front that works and a back that was never made.

### `construction`: does it hold together?
- Parts connect: handles meet the mug, wheels reach the axle, feet touch the floor.
- No holes, inside-out faces, flicker from overlapping surfaces, or pieces floating in the air.
- Hard edges look crisp, curved surfaces look smooth.

Red flags: dark smudges or ripples in the shading of a flat surface; faceting on something meant to be round (outside low-poly style); limbs that pinch flat when bent.

### `scale`: size relationships
Doors, chairs, steps and hands fit each other. Bolts, bricks and wood grain are the right size for the object they're on.

### `materials`: surfaces
- Metal, wood, skin, cloth and plastic look different from each other in how they catch light, not only in colour.
- Texture detail is equally sharp across neighbouring surfaces, with no stretching or visible seams.

Red flags: everything the same plastic sheen; shadows or highlights painted into the texture that disagree with the scene's light; a blurry wall next to a sharp crate; obvious tiling.

### `lighting`: light and mood
- One main light direction, with shadows that agree and contact shadows under objects.
- The subject separates from the background, and neither shadows nor highlights lose the detail that matters.

Red flags: flat light from everywhere; objects that seem to hover because nothing grounds them; bloom washing out the subject.

### `composition`: the shot or the space
A focal point, a foreground and a background, room around the subject, and clusters with gaps between them instead of even spacing.

### `render`: technical quality
Clean edges, no noise, banding, missing textures, cut-off geometry, visible world edges or tool overlays.

## Slop checklist: 3D

Same rules as the other media: a row counts only when it's visible, the brief didn't ask for it, and it's a default rather than a choice. File each hit with `pattern` set to the row's id, and name the part and the angle in `at`.

| id | The tell | Not slop when | Criterion · severity |
|---|---|---|---|
| `D1` | **Primitive stack:** the object is raw boxes, spheres and cylinders pushed together, with no bevels, joins or shaping | Blockout, voxel or toy-block style | form · major |
| `D2` | **Melted detail:** buckles, fingers, text or trims that smear into the surface and mean nothing up close | A sculpt or clay sketch | form · major on the subject, else minor |
| `D3` | **Baked-in light:** highlights and shadows painted in the texture that fight the scene's lighting | Hand-painted style where that's the look | materials · major if obvious, else minor |
| `D4` | **Front-only model:** the back, underside or sides are blank, stretched or mirrored from the front | A flat backdrop seen from one side only | construction · major |
| `D5` | **Showroom default:** a lone object on an empty grey plane or a glowing neon grid, when the brief asked for a place | A turntable or product shot | composition · minor |
| `D6` | **Same-plastic everything:** one roughness and one shine across every material | Toy or clay style | materials · minor, major when the brief names materials |
