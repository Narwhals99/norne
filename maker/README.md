# Character maker

The 3D character maker (body, race, face, hair, beard, outfit, colours, stances and combat moves), opened from the
Figure button on My character. It is its own page so the rest of Norne never loads its 18 MB of models.

Do not edit these files by hand. They are built from the maker's working copy in the project files
(`3d-pieces/maker/`, `build_app.py <repo>`), which also makes the preview. `assets/` holds every model and texture,
`lib/` the three.js r160 add-ons it imports (three.js itself is `vendor/three.module.min.js`).

It wears the app's look: the colours, fonts, buttons and tab bar of every style in Night and Day are copied in from
`css/` by the maker's `theme/extract_theme.py`, and it reads the player's saved style and Night/Day from this device.
When a style changes, rebuild it.

Saving (2026-12-05): the Figure button hands the character's saved look to the maker (this device's localStorage
`norne-maker-in`, js/app.js `makerOpen`), so the maker opens on it. The maker's Save button leaves the new look in
`norne-maker-out` and closes. Inside Norne the maker opens in a frame on top of the app (js/app.js `N.makerFrame`), so Save
and Back only close the frame and Norne keeps running; Norne then puts it on the player's card as `look3d` and saves it (js/sync.js
`takeMakerLook`, once the card has come from the server). Back asks once when the look changed since it was saved.

Equipment picture (2026-12-14): Save also takes a full-body picture of the character for the Equipment panel on the
Inventory screen (`figShot()`, saved with the look as `shot`; the app keeps it on the card as `figShot`). It is added by
`tools/figshot/build_app.py .`, run after the generator and the Bugfolk, faces and Kenku steps.

Human faces (2026-12-21): the 18 faces (`assets/face-*`) are made and put in by `tools/faces/` (see its README).

Fighters' figures (2026-12-15): the 3D fight page opens this maker hidden, as `index.html?bake=1&lod#{id, look, weapon}`,
to record a fighter's figure (body, outfit and the combat moves) the way the ready-made fighters were baked, and posts it
back as `norne-figbake`. Added by `tools/figbake/build_app.py .`, run after the steps above (see its README).

Graphics levels (2026-12-16): Norne opens the maker as `?gfx=<level>&gq=sharp:3,aa:1,shadow:2,models:1` from Settings >
Graphics (js/gfx.js). The maker reads them for its sharpness, smooth edges, shadows and light models; without them it is as
it always was. Added by `tools/gfx/build_app.py .`, run LAST, after the figbake step (its own docstring says what it swaps).
