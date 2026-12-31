# Norne regression checks

Use synthetic data for development. Run these commands from the repository root with Node 24. The browser suites use Playwright, Chrome and WebKit. Put Playwright on the Node module path and set `CHROME_PATH`, `WEBKIT_EXE` if the browsers are installed elsewhere.

```sh
node tools/tests/sync.cjs
node tools/tests/gameplay.cjs
node tools/tests/browser.cjs
node tools/tests/salon.cjs
node tools/maker/check.cjs
```

- **Sync** runs the app's sync code with an in-memory Firestore substitute. It varies the arrival order of cached, current, denied and failed snapshots, restarts clients, and checks writes and deletions. It also checks cross-document payouts.
- **Gameplay** exercises roll requests, fight state, debts, minigames and actions in long campaigns.
- **Browser** starts an ephemeral loopback server, blocks external requests and checks chat input, photo routing, long histories, archive downloads, stale confirmations and tablet controls.
- **Salon** opens the isolated Gambler’s Firzhbal table in Chrome. It checks both roles, six seats, held payouts, stale actions, custom card masking, saved models, reduced motion, context loss and closing the table. See [practice hands](../tavern/README.md).
- **Maker** intercepts asset requests locally and checks isolated saves, missing and late assets, graphics levels, Back and hidden figure renders. See [Maker](../maker/README.md) for regeneration.

For manual UI checks, serve the checkout on a separate origin and open `tools/tests/preview.html`. It runs the pretend table without starting sign-in, Firestore, notifications or service worker registration. Use sample content. The preview resets the table when reloaded.

## Before release

Check a fresh backup and rehearse recovery away from production. Keep raw campaign data out of this repository, browser captures and build logs. Check the candidate against an isolated Firestore instance with disposable users, including a cold open, a cached reload, a player and GM editing concurrently and a refused write. Verify the original records and media bytes after each operation.

The chat archive contains one conversation. It embeds uploaded chat pictures, retains references to external media and omits unrelated campaign documents. It is a review file with no automatic import. A wipe needs an explicit download and acknowledgment for a nonempty chat. The browser cannot verify that the user actually kept the downloaded file. Large deliberate deletes can span several write batches.
