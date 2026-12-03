# Character maker

The 3D character maker (body, race, face, hair, beard, outfit, colours, stances and combat moves), opened from the
Figure button on My character. It is its own page so the rest of Norne never loads its 18 MB of models.

Do not edit these files by hand. They are built from the maker's working copy in the project files
(`3d-pieces/maker/`, `build_app.py <repo>`), which also makes the preview. `assets/` holds every model and texture,
`lib/` the three.js r160 add-ons it imports (three.js itself is `vendor/three.module.min.js`).

It wears the app's look: the colours, fonts, buttons and tab bar of every style in Night and Day are copied in from
`css/` by the maker's `theme/extract_theme.py`, and it reads the player's saved style and Night/Day from this device.
When a style changes, rebuild it.
