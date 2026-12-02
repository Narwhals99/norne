# Parked styles

On 2026-12-02 Jack kept three styles: **Storybook**, **Black & White** (`plain`) and **4-the-gerleez**.
The other five are parked here. They are not loaded, not in the Theme picker, and not part of new work.
Anyone who had one saved now gets Storybook (`N.styleOk` in js/core.js).

| id | Name | Stylesheet | Art |
|---|---|---|---|
| parchment | Parchment & Wax | parchment.css | art/ui/parchment.jpg, vellum-night.jpg, seal.svg |
| oak | Oak & Iron | oak.css | art/ui/oak/ |
| sketch | Sketchbook | sketch.css | art/ui/sketch/ |
| gloss | Liquid | gloss.css | art/ui/gloss/ |
| lux | Onyx & Gold | lux.css | art/ui/lux/ |

The art stays in `art/ui/`. Paths in these stylesheets already point there from this folder (`../../art/`).
Rules for these styles inside shared stylesheets (app.css, edges.css, vignette.css, tod.css, plain.css) were left
in place: they only match when `data-style` is a parked id, which can no longer happen.

## Bringing one back

1. js/core.js: move its entry from `PARKED_STYLES` up into `STYLES`.
2. index.html: add `<link rel="stylesheet" href="css/parked/<id>.css">` after `css/app.css` (before `css/edges.css`),
   and its two page lines from the list below into the `body:has(...)` block.
3. index.html: put its fonts back into the Google Fonts link (list below).
4. Run the theme kit (docs/THEMES.md section 9) and check it still matches main's newer screens. Parked styles were
   not kept up to date after 2026-12-02, so expect to restyle some newer screens.

### Page colours (index.html)
```
body:has(.app[data-style="parchment"]){background:#0e0906}
body:has(.app[data-style="parchment"][data-theme="day"]){background:#dcc79d}
body:has(.app[data-style="oak"]){background:#0f141b}
body:has(.app[data-style="oak"][data-theme="day"]){background:#aabdcc}
body:has(.app[data-style="sketch"]){background:#141414}
body:has(.app[data-style="sketch"][data-theme="day"]){background:#e9e9e9}
body:has(.app[data-style="gloss"]){background:#0b0b0d}
body:has(.app[data-style="gloss"][data-theme="day"]){background:#e6e7ea}
body:has(.app[data-style="lux"]){background:#080809}
body:has(.app[data-style="lux"][data-theme="day"]){background:#d9d8d4}
```

### Fonts taken out of the Google Fonts link
- parchment: `Alegreya+SC:wght@400;500;700;800`, `IM+Fell+DW+Pica:ital@0;1`, `IM+Fell+English+SC`
- oak: `Vollkorn:ital,wght@0,400..800;1,400..800`, `Grenze:ital,wght@0,400..700;1,400..700`, `Grenze+Gotisch:wght@500..800`
- sketch: `Kalam:wght@300;400;700`, `Caveat:wght@400..700`, `Fredericka+the+Great`, `Noto+Emoji:wght@300..700`
- lux: `Marcellus`, `Hanken+Grotesk:wght@400..800`, `Newsreader:ital,opsz,wght@1,6..72,400..600`
- gloss: Outfit is still loaded (the 3D figures use it).
