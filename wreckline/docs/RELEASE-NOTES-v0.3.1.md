# TOTAL LOSS CLUB v0.3.1: release notes

The phone repair, 26 December 2026. No new game in it, only this: v0.3 could not be played on a real iPhone. A tester told us, and these are the two faults.

## What was wrong, and what is different now
1. **"Turn your phone" never went away in the Claude app.** The app keeps a page upright, however you hold the phone. Now the game turns itself. Hold the phone sideways and play. If the picture is upside down for you, tap the small round button on the title.
2. **"Play" and "All modes" crashed the page in Safari.** The game took far too much memory, and an iPhone throws such a page out. Now it needs well under half of it, and Safari no longer makes hidden copies of our shapes.
3. **If a phone still throws the game out,** it comes back lighter and tells you so. Your run is paid. It never crashes and reloads for ever.

## Also better
- If the net is gone for a moment while loading, the game waits. After that there is a TRY AGAIN button.
- On a narrow window on a computer or an iPad the game is a strip instead of a wrong shape.
- Settings > Screen has two new rows: *Phone held sideways* (only on an upright page) and *Light mode*.

## Honest notes
- The crash was reproduced here in Safari's engine on a computer, with a memory limit like an iPhone's. **Nobody has run v0.3.1 on a real iPhone yet.** What could and could not be checked: `docs/PHONE-v0.3.1.md`.
- On phones the very high tones are a little softer, and clouds as well.
- If something goes wrong: open the game again, tap the version number on the title five times, and send a photo of what it shows.

Everything else is as in `docs/RELEASE-NOTES-v0.3.md`.
