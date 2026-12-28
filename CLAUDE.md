# Hamlet

A cosy 3D village builder in ink and watercolour. TypeScript, three.js (WebGPU/TSL with WebGL 2 as fallback), Vite.
Nearly everything is made by code. `main` is built and put on https://krth8.github.io/Hamlet/ by GitHub Actions.
What is next is in `TODO.md`: keep it up to date.

## Working together

- Answer in Norwegian bokmål, briefly. No readme or how-to files unless asked for. Code, comments and commits are in English.
- The panels say things in a few plain English words, in the parchment style: names, one line on what a building does, and
  what is missing. All of them are in `src/ui/words.ts`, and a new building needs its line there. Buttons with only an
  icon have an English `aria-label`/`title`. Nothing is written in the landscape itself.
- One panel at a time (`src/ui/panels.ts`): whatever opens calls `opened`, and the others fold away. Tapping a building
  tells about it, and only the pencil gives handles and lets it be changed (`src/ui/sheet.ts`).
- Every new building or detail ships with its own people and animations in the same round.
- Every new building also has an inside to look into when it is cut open, furnished for its use and with those who are in
  there, wherever that makes sense (not a well, a pavilion or a mine).
- There are never more adults and children than there are beds in houses and hotels. New activities use those who live
  there already. Travellers and the like are exempt.
- When world logic is designed, leave room for years that pass into new eras, for a server that holds the truth, and for
  other themes. They are for later.

## A round

1. Build it, with tests.
2. `npx prettier --write src tests`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`.
3. Look at it in a browser. When a shader changed, look with both WebGPU and WebGL.
4. Commit and push to `main`, never by force. Check that the Pages run succeeded.

## Good to know

- `npm run dev`. Restart the server after editing sources before taking pictures: old modules may linger.
- `#gl` draws with WebGL 2. In dev, `#test` and `#testgl` give `globalThis.game` and stop the animation loop: call
  `game.step(ms)` by hand. Compiled builds have none of this.
- Life is random. `LUCK=3 npx vitest run` tries another life. A change in life code shifts all that follows, so compare a
  failing test over several `LUCK`s with the version before.
- Nothing is launched yet, so no code is written to carry old saves over. New fields are still optional where that is
  simplest. Keys in localStorage begin with `lysningen`, the old name.
- `src/life/goods.ts` keeps the books: goods, homes, trips, well-being, purse. It goes by itself without chance, and is the
  only place where these change. Figures only show what is written there. The numbers are in `src/core/needs.ts`.
- Whoever asks how far it is to something asks `away` in `src/life/ways.ts`: it knows the coach. `src/life/troubles.ts`
  says what is wrong and what to build for it.
- In life, what one place sends another over more than `AFAR` takes a carter's cart (`cartFor` in `goods.ts`), or goes
  slowly by hand (`slow`). `deliveries()` is how well that goes, and one of the two needs that grow (`muchOf`).
  `rolling` in `src/life/porters.ts` are the carts that are seen on the road. In cosy it never holds anything back.
- `src/life/routine.ts` says when: shifts, breaks and how busy each place is by the hour. A new place where people come gets
  its curve there. `src/life/people.ts` says what they do then.
- In cosy those who work at a place come with it and live there. In life they are residents without work who walk there
  and are seen as the crew while they are at it (`src/life/crews.ts`): whatever a crew does asks `leftAt` first.
- How many work and sit in a pub, shop or inn follows from its size (`staffOf`, `guestsOf` in `src/generators/shape.ts`),
  and so do its opening hours (`isOpen` in `routine.ts`). Who looks for a seat asks `tableAt` in `people.ts`.
- Who is to live in a new house is on the way for a while: `dueIn` in `goods.ts` counts down, `src/life/movers.ts` shows it.
  Ask `empty` rather than `left` for whether anybody lives there now. Only a village that is opened has them at home at
  once, so a test calls `forgetBeings()` before it builds.
- `run.year` is how far the year has come: 0 as spring begins, 1 summer, 2 autumn, 3 winter, up to 4 (`src/weather.ts`).
  What has come of the work on the land follows from it and the seed alone (`src/core/crops.ts`), for those who draw it
  and those who work there alike. A test that wants a season sets `run.year`, and `run.spring` or `run.winter` with it.
- What people gather for (a wedding, the bonfire, a market) is a `Party` in `src/life/being.ts`: its guests ask it
  what to do next. Errands of a season go in `ofSeason` in `people.ts`. `src/life/props.ts` sets things out and finds open
  ground, a few places each frame with `seek`.
- The stage and the theatre are one place, put down as the tiniest (`first` in its `Span`): small enough it is `openAir` (`src/core/makers.ts`), without a house, a crew or
  rooms, and a troupe comes by. What the crew of a larger one plays is a table in `src/life/plays.ts`.
- There is no electricity: all light is from a flame, in a lantern, a lamp, a candle or a fire.
- Low clouds come with rain and snow (`CLOUDS` in `src/render/post.ts`): scattered heaps, each at its own height over the land
  as it lies smoothed out (`src/render/lie.ts`), out to the horizon. A few steps along each ray, at a quarter of the size.
  They stay as one comes close, and only the last few metres before the camera are free of them. `clouds` in `src/quality.ts` is how many steps.
- Rain, snow and leaves (`falling` in `src/render/air.ts`) are only where the camera looks, however high up it is. Each has a
  depth of its own and keeps its place over the land, so it is no film on the screen.
- The hills behind all land are painted on the sky. They take their light from `U.land`, and their feet stand in the haze.
- Lights that come and go (fires, the tree, lanterns over the street) are handed in with `shed` in `src/life/lights.ts`.
- How finely the game is drawn is one of four grades (`src/quality.ts`, a single table): ask `fine` for whatever may cost
  more on a strong device, and `whenFine` to hear when it changes. `src/core/grade.ts` judges which one fits.
  A touch screen that cannot keep 50 frames a second first gets 30 even ones, without `glow` and `shade` (`calm`).
- All that is put down as `glass` and is lit throws light by itself on high and ultra (`src/generators/shining.ts`): around
  itself with `BURNS` and `EMBERS`, and otherwise out along its own z, which must point away from the wall.
- The ground shader samples 16 textures, which is all WebGPU allows: another map must share one (`texO` has two in it).
- An inn has rooms to live in (`rentersIn`, beds like any other) and rooms for travellers (`roomsIn`), who only visit.
- In a `cosy` village nothing goes wrong and nothing warns. Whatever has consequences asks for `realm.mode === 'life'`.
- Villages are plain data in `st` (`src/core/village.ts`). A seed `s` is what identifies a thing.
- `src/core/catalog.ts` is the one list of all buildings: which shelf each is on, and what it makes out of what. Raw
  materials come out of nothing, crafts make something out of them, and shops and services use it up. A new building
  goes in there first, and the menu, the goods and the carts follow. `also` is what comes with the rest by itself (hides,
  wax): ask `gives` for all that somebody makes. `more` is what a shop only keeps when somebody here makes it.
- What has room in it is pulled larger by each side, houses and places alike: `src/core/size.ts` is the standard, and what
  is inside follows from width and depth (`src/core/plots.ts`). Only what is one single thing grows in steps (`g`).
- All that has walls can be made of timber frame, stone or logs, houses and places alike (`src/core/made.ts`). A place
  drawn with `walls`, `drum` and `gable` from `src/generators/craft.ts` follows by itself: add it to `WALLED`.
- A castle is a tree of parts (`src/core/castle.ts`). Each is a `House` with `u: KEEP`, and hangs on a face of another
  (`on`): a wall at any floor, or the roof. `settle` puts them where they belong. Those on the ground are in
  `st.houses`, those further up in `st.aloft`: ask `built()` for all, and `st.houses` for what one can walk up to.
  `src/generators/part.ts` draws one, `chambers.ts` says what each floor is for, and `inFront` what is hidden while one
  looks in. The towers of a ring wall are drawn as parts too, and a wall that ends by a part goes into it (`into` in
  `src/world/fort.ts`).
- Ways about a castle high up follow from how it stands and are never saved: `src/world/upper.ts` finds the doors onto
  flat parts and bridges (`decks`), and `fort` the runs of the walk, its doors and its steps. Whoever is up there has a
  `level`: ask `footing` for the wall. `climbs` in `src/generators/inside.ts` are the stairs in the house that is open.
- A drawbridge comes by itself where a path meets water right outside a gate (`src/world/moat.ts`), in place of the
  bridge the path would have had. It is laid out anew while it moves (`src/generators/leaf.ts`), outside the chunks.
- The camera turns about a point with a height of its own (`ct.y`, `src/input/pivot.ts`). Dragged, it goes just as far as
  the hand, and only its height follows the land, little by little (`hover`), which it does close by and not from far away
  (`nearby`): there only the camera itself is lifted over what is in its way. Before it is turned it is put onto what is
  seen in the middle (`settle`). What is chosen is looked at with `lookAt`, which keeps its height until one moves on.
- A tool can be on the shelf of another group too (`LENT` in `src/input/tools.ts`): ask `groupNow` for the one that is
  open. `shelf` in the catalog moves a building to another group, and `too` puts it there as well. Its `branch` still
  says what it is in the books.
- Pulled by an end a line goes on in one sweep the way it was going (`drawnOut` in `src/core/bend.ts`), and what was there
  stays. Pulled elsewhere it is drawn anew as one soft curve through its beads (`threaded`), and the further it is
  pulled, the more of them come along. `beadsOf` knows where they are: they stay where they were put while the game runs.
- Bridges of stone and wood have beads like all other lines, and a straight one stays straight when it is pulled by an end
  (`swung`). One that hangs is always straight, whatever its line does: ask `wayOf` for the way a bridge goes.
- A bridge that hangs (`OF_ROPE` in `src/generators/bridge.ts`) goes from edge to edge and is for those on foot only. Under
  any bridge with `HEADROOM` one can walk: whoever moves about asks `footOf` in `src/world/roads.ts` for how high up they
  are, not `floorAt`. What hangs in ropes is put down as `sling`, which sways.
- The land is done over in blocks of 8 by 8 cells (`rebuildGround` in `src/core/terrain.ts`), and only those where what lies
  near has changed. What varies along a line there follows from the place and never from how far along it is, and `curve`
  parts a line every 12 points, so that what is far from a change stays exactly as it was.
- Land is shaped in `src/core/sculpt.ts`: brushes that work while held, and what is pulled out (`clay`: a hill, a slope),
  which is laid anew from how the land was until it is let go of. What is raised widens as it grows (`heap`).
  A slope follows the line that is drawn, from the height where it begins to the one where it ends, and is a ledge in a wall.
- Stones follow from the shape of the land alone (`src/core/rocks.ts`): bundles of pillars where it is a cliff (`tall`),
  great blocks at the foot, small stones between. Along an edge they are small, and larger and larger down the wall below
  it. None stands up through a path or a house: ask `room` for how large one can be. `src/render/rocks.ts` draws them, one tile a frame.
- Where water passes a ring wall follows from the land (`Sluice` in `src/world/fort.ts`), and is never saved.
- All sound is made by code (`src/sounds`): `library.ts` is the list, with who makes each sound, how far along the ground
  (`reach`) and from how high up (`carry`) it is heard, and `even` to level it against the others. Small things are only
  heard close by. A new building or act gets its sound there. `EARS` are the knobs for it in `#dev`.
- Lists that saves or shaders index into (kinds, acts, kits) are only added to at the end.
- `src/generators` builds the parts in cached chunks with three levels of detail (`src/lod.ts`), `src/world/roads.ts` is
  what people walk on, `src/life` is everyone who lives there, `src/film` the camera that goes by itself when left alone,
  `src/render/post.ts` the picture's effects.
- Tests that import `input/tools` or `input/things` mock `render/lamps`, `render/stage` and `input/camera`.
- `tests/seams.test.ts` builds everything and looks for two colours in one plane, which flicker, and for windows that are
  hidden. What lies on something else stands out from it by a centimetre, and what reaches over its neighbour takes turns.
