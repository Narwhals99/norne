# Fighters' figures, made by the character maker

Jack, 2026-12-15: when Jake puts NPCs in a fight and they have no figure designed by Jake, make them one from their
card, mostly race and weapon, with clothes improvised unless their gear says otherwise.

How it fits together:

1. `js/figauto.js` (`N.fig3d(token)`) gives every fighter a look: Jake's own 3D figure for the NPC (the 3D figure
   button on the NPC card), a player's saved character, or one worked out from the card (race and its heads, skins and
   build, weapon, armor and clothes, job, age, Strength, the old toy figure's body). Creatures the maker can't make
   (horses, apes, wolves) keep a ready-made fighter. The GM's device puts it on the token (`t.l3`, js/sync.js), since
   players can't read NPC cards.
2. `N.f3dState` sends it to the fight page (`fight/?live=1`) as `{k, l, w, b}`: key, maker look, weapon, stand-in.
3. The fight page (`fight/js/figcache.js`, source in the project files `3d-pieces/fight-scenes/`) shows the stand-in,
   opens `maker/index.html?bake=1&lod#...` in a hidden frame, one figure at a time, and swaps the figure in when it
   comes back. Figures are kept in this device's IndexedDB (`norne-fig3d`), made again when the maker changes.
4. This folder's `build_app.py` adds the bake mode to `maker/index.html`:
   - swaps the maker's moves code for `moves_code.js` (adds the run and guard cycles the fighters use),
   - lets the bake step the maker's render loop itself (`window.__bakeHold`),
   - reads the look from the address (`BAKE_IN`) instead of the Figure button's hand-over,
   - records every clip (guard, run, the weapon's attacks, hit, block, dodge, down) the same way the fight areas'
     `tools/bake-anim.js` baked the four ready-made fighters, and packs it in the same format.

Run it after the maker generator and the Bugfolk, portrait, Kenku and `tools/figshot` steps, and before `tools/gfx` (the
graphics levels step, which runs last):

    python3 tools/figbake/build_app.py .          # patch maker/index.html
    python3 tools/figbake/build_app.py . --check  # say whether it is up to date

It is safe to run again: each part is replaced between its markers.
