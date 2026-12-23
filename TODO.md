# TODO

## Now: performance on the tablet

The Lenovo Idea Tab Pro is the least that the game should run well on. It began to throttle after a while.

- [ ] Copy localStorage to a file outside the repository before anything else. Never change the player's village.
- [ ] Measure the installed web app with a full village, over USB:
      `adb forward tcp:9222 localabstract:chrome_devtools_remote`, then Chrome DevTools on port 9222.
      Frame times for 60 s, a profile of 10 s, and `adb shell dumpsys thermalservice` every 30 s for 15 minutes.
- [ ] Note resolution, WebGPU or WebGL, and frame rate (shown at the bottom of the settings while they are open).
- [ ] The same in the screensaver. It runs at full rate, while the idle game on touch screens runs at half.
- [ ] Turn off one thing at a time (shadows, occlusion, depth of field, glow, grass, people) and see what each costs.
- [ ] Shadows: how often they are redrawn, and what that costs. This was put off until it could be measured.
- [ ] Improve the most expensive first, and measure again on the same village.

To try changes on the tablet before they are out: `adb reverse tcp:5200 tcp:5200`, `npm run dev -- --port 5200` and
open `http://localhost:5200/`. That address has its own localStorage, so put a copy of the village there.

Already in place: about 60 frames a second, or 72 where the screen does 144 (`src/core/pace.ts`), half rate when idle, lower resolution when it
is slow (`adapt` in `src/main.ts`), three levels of detail (`src/lod.ts`).

## Next

- [ ] Loading screen: a picture of the scene the player builds for it (`src/cover.webp`)
- [ ] The screensaver films a market from any side. Find its front.
- [ ] Life of the seasons: harvest, clearing snow, markets that follow the year
- [ ] More feasts besides weddings

## Later

- [ ] Needs and happiness that can be turned on: hunger, boredom, reasons to build different things
- [ ] Years that pass: buildings are renewed, later cars and trains
- [ ] Hot air balloon as a rare guest, a mail coach that stops at the inn, a railway station in a later era
- [ ] Other themes, such as Middle Eastern and science fiction
- [ ] License texts for three.js and the fonts inside the app
