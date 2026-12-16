# Working on Norne

Use Narwhals99/norne as the source of truth for all Norne changes. Start from the current repository or the relevant saved review branch in a cloud workspace. Assume Jack's PC is off.

Before presenting work for review, commit the exact editable revision to a cloud branch. Include the source assets needed to reproduce the result. When an asset belongs outside this public repo, save it in appropriate durable cloud storage and record its version and location privately. Preserve source models, textures and scripts alongside exports where applicable.

For user-facing changes, provide an interactive preview that Jack can open on his phone from the saved revision. Use the actual changed code and assets. Test the affected interaction and report what was verified. Keep preview data and edits isolated from the live campaign. For changes without a visible interface, provide the relevant verification result and revision.

Include the commit link with each review. When Jack approves a version, record the approved commit in a durable review record so later sessions can resume from that exact revision.

## Norne house rules

- Work on a branch and open a pull request. Never push straight to `main`; Jack merges.
- This repo is public. Never commit GM lore secrets, hidden wiki text, personal emails or private notes. GM-only lore lives outside the repo.
- Every UI change: show Jack a phone screenshot AND a desktop screenshot before asking for review.
- Themes: only Storybook, Black & White and 4-the-gerleez are kept. The others are parked in `css/parked/`; leave them out of new work.
- Jack hates filler text. No repeated subtitles, eyebrow labels or explainer lines in the UI.
- When `firestore.rules` changes, the merge does not deploy it. Give Jack step-by-step instructions to paste the file into the Firebase console Rules tab and press Publish, and never assume he has done it.
- GitHub Pages caches: phones can run the old JS for about 10 minutes after a merge. The app shows a "Norne was updated / Reload" toast.
- `maker/` and `fight/` are generated. Do not hand-edit them; change the source and re-run its `build_app.py <repo>` (see `maker/README.md` and `fight/README.md`).

## Graphics levels

The app has five graphics levels: Low (old phone), Medium (new phone), High (old computer), Extra (mid-range computer) and Max (everything on), plus a Custom mix, in Settings > Graphics. Each level is a set of levers in `js/gfx.js`. The plan, the budgets, the levers and the register of what they cost are in `docs/graphics-levels.md`.

- Anything you add that costs frame time, memory, download or battery (3D, shaders, particles, animation, blur, big pictures, video) gets a level when you add it: put it under a lever in `js/gfx.js` (an existing one, or a new one with its value at each level). Measure it, give it a cost (free, light, medium or heavy), and add it to the register in the same change.
- Every level must keep working. Say what the levels below your feature show: a cheaper version, or nothing. Levels change looks, never what a player can learn.
- Read the levers through `N.gfx()` in the app (it covers Custom); pages and engines of their own take the level and their levers (`?gfx=<level>&gq=...` from `N.gfxQuery`, or `level` and `levers` options). Do not read `norne-gfx` yourself or invent your own device checks. A level is a ceiling: code may step down on a slow device, never up past the chosen level.
- With a graphical change, report its cost at the levels it touches, and show screenshots at Low and at the highest level it changes, on top of the usual phone and desktop pair.
