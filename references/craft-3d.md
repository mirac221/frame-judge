# Craft: 3D

Read once per session, before making a model, a character, an environment or a render.

## 1. Big to small

1. **Reference first.** Find or ask for pictures from the front, side and back. Write down three proportions you'll hold to ("the handle is as tall as half the body").
2. **Silhouette.** Block the big shapes and look at them as a solid black outline. If you can't tell what it is, detail won't save it.
3. **Medium shapes, then small ones.** Leave calm areas, and put detail where the eye should go.
4. **Then edges.** Real objects don't have perfectly sharp corners. A small bevel catches the light.

## 2. Make it hold together

- Parts overlap or join. Nothing floats, and feet and wheels touch the ground.
- Don't leave two surfaces in the same place: they flicker.
- Build the back, sides and underside too, unless the camera can never get there.
- Check scale against a person: put a character or a 1.8 m figure next to it.
- If it bends, pose it at the extremes and look at the shoulders, elbows, hips and knees.

## 3. Surfaces and light

- Vary how shiny things are, not only their colour. Rough next to polished reads as two materials.
- Keep texture sharpness even across neighbouring objects.
- Keep light out of the colour texture, unless the style is hand-painted.
- Light with a purpose: one main light, a softer fill, and something behind the subject to separate it. Check that shadows ground every object.
- Look at the image in greyscale. If the subject disappears, fix values before colours.

## 4. Spaces

- Foreground, middle, background. One focal point.
- Group props in uneven clusters, and leave empty floor between them.
- Rotate, scale and swap repeated pieces so they don't read as copies.

## 5. Capture

Render with neutral light first, then the final light. Capture front, back, both sides, a three-quarter view and the angle people will really see, plus a wireframe if clean geometry was asked for. For a turntable, make a clip and cut it with `video-frames.mjs`. See [capture.md](capture.md).

## Sources

- The silhouette-first, neutral-light, game-distance and texture-density checks are common to published game-asset review checklists.
- Baked-in lighting, fused parts and blob shapes as signs of generated models: 3D artist Liz Edwards, reported by Game Developer.
