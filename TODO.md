# TODO

## Now: performance on the tablet

The Lenovo Idea Tab Pro is the least that the game should run well on. It began to throttle after a while.

- [x] Copy localStorage to a file outside the repository before anything else. Never change the player's village.
- [x] Measure the installed web app with a full village (31 houses, 34 lamps), 15 minutes over USB.
- [x] Turn off one thing at a time and see what each costs.
- [x] Lower resolution floor on touch screens, 0.85 to 0.7 (`adapt` in `src/main.ts`).
- [x] The ground near the camera painted into pictures that wrap, a strip at a time (`src/render/ground.ts`,
      `src/core/strips.ts`). With an empty scene the ground was 5 of 24 ms a frame on the tablet.
- [x] Measure the painted ground on the tablet, cool, portrait 715×1050 at 0.7: both near 60, but the GPU lag fell from
      about 45 ms to about 25. `probe-paint` = `0` in localStorage turns it off in dev.
- [x] Measured a large village (219 people) over 10 minutes from cold: 60 frames a second at first, 51 after two minutes and
      43 from then on, held there by the heat (47.5 °C at the skin). 38 while the camera moves. What takes the time once it
      is warm is JavaScript: 9 ms a frame cold, 20 warm.
- [x] Four grades, from low to ultra, for how finely it is drawn (`src/quality.ts`, judged by `src/core/grade.ts`). The game
      finds it by itself, the player can choose, and it only goes up as a village is opened.
- [x] Windows, forges, ovens and the lanterns on buildings throw real light, on high and ultra. On a computer it cost
      nothing that could be measured, with 1224 lights in a village of 75 houses.
- [x] Pulling a stream or a path only does over the land right around where it changed, in blocks of 7 m, and the rest of
      the line stays put. In a village of 75 houses on a computer slowed down four times: 803 → 174 ms for each time.
- [x] The grades on the tablet, warm (47.5 °C at the skin), 75 houses in the evening, upright. The game goes down to low
      within half a minute, and rightly so. Frames a second standing still, with FXAA: low 50 (715×1050), middle 32–35
      (1022×1500), high 18 (1328×1950). With 4 samples: middle 29, high 16. Lights cost 9 ms of 56 a frame on high.
- [x] A touch screen that cannot keep 50 frames a second is given 30 even ones at the same grade, without light from
      buildings, and only a lower grade if that is too much too. It tries for 60 again each time a village is opened.
- [x] Measured on the tablet, 75 houses at middle: 30 even frames standing still (nine of ten within 35 ms), 28 on the
      move with a few halts of 150 to 220 ms. It never went down to low.
- [ ] How warm does it get in the long run? 47 degrees after four minutes at 30 frames, and still rising.
- [ ] The steps between the grades are too long on touch screens: from 20 to 30 to 56 ms. Fewer points in middle and high,
      and see whether fewer lights at a time make room for them further down.
- [ ] Less JavaScript a frame.
- [ ] Measure it warm, over 15 minutes, in the installed web app.
- [x] Shadows cover what the camera sees, out to 60 m + 3 × its distance (at most 420), and fade at the edge of the map.
      The map is 4096 on computers and 3072 on touch screens. Before, a square around the middle of the view, so what lay
      further off had none, and shadows came and went as it moved. Measure on the tablet how often it is drawn anew.
- [x] Buildings that only change their detail no longer build the whole village again (`detailParts`). With the camera
      moving on a computer, the slowest 5 % of frames went from 38 ms of JavaScript to about 5. Measure on the tablet.
- [ ] Glow is 9 passes that each cost about the same whatever their size: fewer levels.
- [ ] Shafts from the sun and moon (`SHAFT` in `render/post.ts`, knobs at `#dev`): measure them on the tablet (24 steps
      at a quarter of the size), and settle how strong they are by default.
- [x] Baked AO is out again: it was always late, and left shade behind where something was taken away. SSAO does it all,
      stronger than before, and is off (`shade`) where only 30 frames a second are drawn.
- [x] A full village (75 houses, 230 people), warm, landscape 1144×620, before and after twice over: 35 → 42 frames a
      second still, 16 → 25 with the camera moving. What did it: flowers look up what is built in squares (`takenIn` in
      `world/nature.ts`), buildings change detail at most every 150 ms, shadows are drawn once for each step of the sun
      instead of several times, houses are drawn first and the sky last, and the four samples are not written to memory.
- [x] Mountains cast their shadows into the valley whether they are in view or not (`BEYOND` in `render/stage.ts`).
- [x] No more halts as the camera moves: figures that look alike share a shader, and details and flowers come
      a little at a time. On a computer slowed down four times the slowest 1 % of frames went from 84 to 32 ms.
- [x] Simpler shaders at a distance: noise finer than a pixel is left out (`faint` in `render/parts.ts`), the grass
      further off is painted once for all land (`afar` in `render/glsl.ts`).
- [x] Both measured on the tablet, warm, 89 houses: 24 → 35 frames a second with the camera moving, the slowest 1 % of
      frames 196 → 54 ms. The shaders save 2–3 ms of 24 when looking out over the land, and nothing close by.
- [x] Edges are smoothed over time (TAA) on touch screens and with 4× MSAA elsewhere: 3 ms a frame less, 44 → 47 frames
      a second. Taken out again: people were smeared and it flickered.
- [x] Edges are smoothed in the finished picture on touch screens (FXAA, `src/render/edges.ts`), softly enough to leave
      the thin ink lines whole. `Edges` at `#dev` has its numbers, and 4 samples after a reload.
- [x] FXAA on the tablet: 3–5 ms a frame less than 4 samples in middle, 7 in high.
- [ ] See whether far roofs and grass shimmer as the camera moves with FXAA.
- [x] Roofs of turf have the grass of the ground (`turf` and `sward` in `render/parts.ts`), with far fewer parts.
- [x] Half as many draw calls far off (150 → 69 in a full village, 180 → 74 as far out as it goes): the ground is one
      mesh for each step of detail, and figures there are none of are not drawn. 15–25 % less JavaScript a frame on a
      computer slowed down four times. Measure on the tablet.
- [ ] What is left with a full village is pixels: resolution and shaders. All triangles together cost 0–3 ms of 24, so
      fewer of them far off is not worth it. The size of the shadow map costs nothing.
- [ ] Set light, shadows and fog by what the player finds with the knobs at `#dev` (`copy all` gives them all).
- [ ] The same measurement in the screensaver.
- [ ] Lighter post effects on touch screens: occlusion, depth of field and glow together cost about 9 frames a second.
- [ ] Measure again in landscape: the second run was in portrait, so the two are not quite alike.

What was found (Chrome 159, WebGPU, rAF is held at 60 Hz although the screen can do 144):

- The GPU is what holds it back, and the heat. JavaScript takes about 9 ms a frame. Thermal status 2 after a minute.
- Floor 0.85, landscape 1389×835: 54 at first, then 37–48, about 47 on average, many frames over 25 ms.
- Floor 0.7, portrait 715×1117: 50.5–52.6 the whole 15 minutes, steady, but not 60. The GPU still lags about 60 ms.
- Cost of each, by turning it off at the same size: shadows up to 8 (noisy), all post effects together 9, 4× MSAA 4,
  resolution 0.85 → 0.7 about 10. Grass, people, the size of the shadow map and one shadow tap instead of four: 0–2.
- Shadows are not redrawn while the camera is still. What they cost is the lookup in every pixel.
- Without MSAA edges are visibly jagged; kept for now.
- A cap of 48 a second would be even on 144 Hz, but Chrome draws at 60 Hz here, where 48 would stutter.

Scripts for the measurements are not in the repository: a CDP client over `adb forward`, which wraps
`requestAnimationFrame` and `GPUCanvasContext.getCurrentTexture` to count frames drawn, and
`queue.onSubmittedWorkDone` for how far the GPU lags. Frames a second say little on a warm tablet: stop the loop, draw a
few frames in a row, wait for `onSubmittedWorkDone`, and take turns between the variants. Dispose of a render target after
changing its options, or its pass is silently dropped.

To try changes on the tablet before they are out: `adb reverse tcp:5200 tcp:5200`, `npm run dev -- --port 5200` and
open `http://localhost:5200/`. That address has its own localStorage, so put a copy of the village there.

Already in place: about 60 frames a second, or 72 where the screen does 144 (`src/core/pace.ts`), half rate when idle, a lower grade when it
is slow (`src/quality.ts`), three levels of detail (`src/lod.ts`).

## Now: more to build

45 new places are in. `src/core/catalog.ts` says what each is for and what it makes, `src/core/trades.ts` how it is laid
out, `src/generators/places.ts` and `trades.ts` what they look like, `src/life/trades.ts` what their people do, and
`src/generators/rooms.ts` what is inside. The last 13 (what beer, wine, cheese and pots are made of, and town hall, post,
fire station and wash house) are in files of their own: `core/`, `generators/` and `life/holdings.ts`, and `halls.ts`. Buildings are on four shelves: raw
materials, crafts, shops and services, homes. Leisure and the castle have buttons of their own.

- [x] Growth for hospital (by its sides), library, harbour and boatyard (in steps: reading rooms, warehouses and a
      lighthouse, a sail loft and a second slip)
- [ ] Growth for those that have none yet: pavilion, maze, bath, watermill, hunter, doctor, mine, lookout, cartwright
      (`expands` in `src/core/trades.ts` tells who grows in steps)
- [ ] Growing costs money or goods, once there are any
- [x] Every place catches the line of the path, or of what is next to it, when it is turned, and stops where there is no
      room (`turning` in `src/input/things.ts`)
- [x] More that a society needs: tannery and shoemaker (hides from the hunter), tailor (cloth), chandler (wax from the
      bees), glassworks (stone and charcoal), and a theatre lit by candles: `core/`, `generators/` and `life/makers.ts`,
      and `parlours.ts` for their rooms
- [ ] A brickworks (clay), and glass and bricks as something that better houses are built of
- [x] Plays at the theatre that several act in together (`src/life/plays.ts`), and the stage and the theatre as one: a
      stage for travelling musicians when it is small, then a house for the actors, and rows that rise around it under
      sails of linen when it is large (`theatreIn` in `src/core/makers.ts`)
- [x] Castles put together of parts: any wall or roof can be built on, at any floor, and each part has a shape, a top and
      openings of its own (`src/core/castle.ts`). Ring walls join them, can be raised, and have towers to choose and a
      roof over the walk
- [x] Water through a ring wall: a drain with bars for a brook, arches for a river, and shorter stakes over it in a palisade
- [x] People who go up the stairs of a castle, over its bridges and from the wall into its towers, and steps from the yard
      up to the wall
- [x] Drawbridges where a path goes out of a castle over water, drawn up for the night
- [ ] On hold, it may clash with all the finished buildings. The same for ordinary houses: tap a wall or a roof and build right there. First a wing, a bay, a gallery and a dormer,
      then rooms over the street to the next house. Fewer and more finished choices than for a castle, in the walls and
      roof of the house, with rooms inside, and more beds in a large wing. What is not touched, the game still adorns by
      itself. Begin with a sketch of the four on one house
- [ ] Measure a large castle on the tablet
- [ ] The post rider starts from the post office where there is one, and a fire is something that can happen
- [ ] Stone is only used by the glassworks and the castle
- [ ] A ship that sails in and out of the harbour, and is the one from the boatyard
- [x] Shop, weaver and potter with a look of their own (`src/generators/looks.ts`)
- [x] Simpler panels with a few words, one at a time, and a pencil before anything is changed
- [ ] Names in the settings panel too
- [ ] Birds that gather in flocks, glide, and pass high over the land; gulls by the harbour (an idea, not decided)
- [ ] Money and materials for building wait until the cosy mode is as it should be
- [x] Measure a full village with all of them on the tablet

## Goods, needs and taxes

The books (`src/life/goods.ts`, by the rules in `src/core/needs.ts`) go by themselves once a second and without chance.
Those who are seen with a basket or a cart only show what is written there. `tests/town.ts` raises a whole town to run.

- [x] Stores that grow with the building, are saved, and say what is missing
- [x] Things are made where somebody is at work, and carried by those who live there; carts for what is far away
- [x] Households that use up food, fuel, drink and wares, and a well-being that follows from what they have
- [x] Two ways to play, chosen with a new hamlet: cosy, where nothing goes wrong and nothing warns, and life, with signs
      over the buildings, a purse, tax, and people who move out and in
- [x] A sheet beside whatever is tapped that tells what goes in and out and who works there
- [x] Few are up at night, children go in before it is dark, toys are only for children
- [x] A rhythm to the day (`src/life/routine.ts`): work, a break, shopping on the way home and an evening out. Two behind
      a counter take turns, those without work of their own lend a hand nearby, and each place has its busy hours
- [x] In life: a pool of those without work that every new place draws its people from, and more homes when it is empty
- [x] Pubs, shops and inns have staff, guests and opening hours by how large they are, and a large one uses more
- [x] Inns have rooms to live in and rooms for travellers, who stay for a day or two and use the village
- [ ] Choose which places get people first, when there are too few
- [x] New families come walking along the road with what they own, some with a cart, and the house is dark until then
- [ ] Those who run a place in a cosy village come walking too, and so does the priest
- [x] Getting about as a need of its own: it counts more the further beyond 100 m people have to walk, and stops with a
      horse and coach are what helps
- [x] Goods from place to place as a job: the carter. In life, what is further than 45 m takes one of its carts, or goes
      slowly by hand. Deliveries is a need of its own, that counts more the more there is to bring far
- [x] A village built as somebody would who does not know how it works (farms far out, shops in the middle, crooked roads),
      five times six hours: about 200-235 people, 4-7 carters where it is life, and nobody moves out
- [ ] A choice of what carts bring first, and carts that take something back with them
- [x] A village built as its panel advises, run for four hours at a time (cosy, life, all seasons, and a player who only
      builds homes). People were on their way 70 % of the day: now they stay longer and go from one thing to the next
- [ ] They are still walking 55–60 % of the day. What is left is mostly how far it is, and how slowly they go
- [ ] In `life` nothing is hard for those who follow the advice, and it takes two hours before anybody leaves those who do
      not. The purse is mostly spent on orders from far away, which nobody is told
- [ ] Other things than a coach on the same lines in later eras: trams, buses
- [x] All about the village behind the face: needs, what to build for them, what is short, work, purse and tax
- [x] A town with one of everything run for days, in cosy and in life: households buy all sorts of wares, large and distant
      workshops get more loads at a time, what is missing is traced back to its source, and plays draw the whole village
- [ ] Building costs money and goods in `life`
- [x] An empty house looks empty: dark windows and no smoke
- [ ] Those who live in the huts where they work can leave too
- [ ] Illness, and a use for the doctor beyond being there
- [ ] A shift at night for a few: baker, watchman, innkeeper are up already, but the works stand still

## Next

- [ ] New looks for adults, children and horses, made of distance fields and thinned out to few triangles. Open
      `mockups/figures/index.html` to see the four that are to choose from, beside those of today: storybook, turned
      wooden toys, natural folk and stout gnomes. None is chosen yet. Then, in the one that is, more variety: builds, hats,
      beards, ages and clothes for each trade, with all the joints and tools that `src/render/figures.ts` has now.
      `make/build.mjs <style>` and then `make/pack.mjs` make them anew. `build2.mjs` has five wilder ones (cloaks, long
      legs, beans, blocks, animals), which had too much that was odd
- [ ] Loading screen: a picture of the scene the player builds for it (`src/cover.webp`)
- [ ] The screensaver films a market from any side. Find its front.
- [x] Spring, and land that follows the year (`src/core/crops.ts`): ploughed and sown, green, golden, reaped row by row,
      sheaves and stubble. Orchards bloom and are picked, calves and lambs are born, storks come and go, rugs are beaten
- [x] Summer and autumn: haymaking with haystacks, more bathing, a bonfire at midsummer; leaves raked into heaps that
      children jump in, a market with pumpkins and apples
- [x] Winter: streets cleared of snow with shovels (`src/life/shovel.ts`), sledging where the land falls away
      (`sledge.ts`), a Christmas market around a tree (`bazaar.ts`) and fir with lanterns across the streets (`garlands.ts`).
- [x] Higher land (45 m), wider brushes, a tool for hills and one for slopes; mountains that widen as they are raised
- [x] Cliffs of pillars and great blocks, on wild mountains and those made by hand
- [x] A slope that follows the line that is drawn, and bridges that hang over a gorge, with room for a road below
- [x] Low clouds among the hills when it rains or snows, and hills in the distance that have the light of the hour
- [ ] Measure the low clouds on the tablet: `Low clouds` at `#dev`, and `clouds` in `src/quality.ts` for how many steps.
- [ ] Measure the cliffs on the tablet, in the mountains and while a mountain is raised.
- [ ] Vineyard, hops and herbs still look the same all year
- [x] When only the season turns nobody is settled anew (`turned` in `src/life/life.ts`): no more halts of 20 to 55 ms.
- [ ] Measure the seasons on the tablet: the map of what is shovelled, and the lights over the streets.
- [ ] More feasts: weddings, the bonfire, the harvest and the Christmas market are there

## Later

- [ ] A plain building that additions make into something: an oven and a counter make it a bakery, a sign and tables a pub.
      Instead of ever more finished buildings. To be thought through against all that is in the catalogue already
- [ ] On Google Play and on the web, free, with one ad at the start at most and never while one plays. None the first ten
      times it is opened, and about a dollar, once, takes them away for good. The Play version as an app of its own around
      the same build. A new personal account needs 12 testers for 14 days first
- [ ] Years that pass: buildings are renewed, later cars and trains
- [ ] A mail coach that stops at the inn, a railway station in a later era
- [ ] More ways to play: a timeline through the eras, and multiplayer where the server holds the truth (the books can be
      kept there as they are); friendly or not
- [ ] Other themes, such as Middle Eastern and science fiction
- [ ] License texts for three.js and the fonts inside the app

## Sound

- [ ] Level the new sounds by ear (`Sound` in `#dev`): so far they are only levelled by what was measured.
