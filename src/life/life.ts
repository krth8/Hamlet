import { run } from '../state';
import { version } from '../core/grid';
import { st } from '../core/village';
import { plans, world } from '../generators/build';
import { scatter, wary, wildlife } from './wildlife';
import { chart } from '../world/roads';
import { guards } from './guards';
import { live, type Being } from './being';
import { stepIndoors } from './indoors';
import { fowl, shoo } from './fowl';
import { chartFun, stepFun } from './leisure';
import { arrive, forgetVisitors, visitors } from './visitors';
import { forgetPassers, keepPassers, stepPassers } from './passers';
import { forgetToys, keepToys, stepToys } from './toys';
import { forgetSites, keepSites, stepSites } from './sites';
import { forgetTrades, keepTrades, stepTrades } from './trades';
import { forgetWork, keepWork, stepWork } from './work';
import { forgetCoaches, keepCoaches, stepCoaches } from './coach';
import { chartStops } from './ways';
import { forgetCarts, keepCarts, stepCarts } from './carts';
import { dark } from '../generators/fittings';
import { empty, forgetGoods, homes, moved, stepGoods, stores } from './goods';
import { forgetMovers, stepMovers } from './movers';
import { forgetTeams, keepTeams, stepTeams } from './plough';
import { pets } from './pets';
import { chapels, forgetChurch, keepChurch, stepChurch } from './church';
import { forgetWash, keepWash, stepWash } from './washing';
import { forgetRugs, keepRugs, stepRugs } from './rugs';
import { forgetHay, keepHay, stepHay } from './hay';
import { forgetLeaves, keepLeaves, stepLeaves } from './leaves';
import { forgetBonfire, keepBonfire, stepBonfire } from './bonfire';
import { forgetBazaar, keepBazaar, stepBazaar } from './bazaar';
import { forgetGarlands, keepGarlands, stepGarlands } from './garlands';
import { forgetShovel, keepShovel, stepShovel } from './shovel';
import { forgetSledges, keepSledges, stepSledges } from './sledge';
import { forgetBathing, keepBathing, stepBathing } from './bathing';
import { passed } from '../core/crops';
import { forgetSills, stepSills } from './sill';
import { forgetDoors, hangHigh, stepDoors } from './doors';
import { decks, type Door } from '../world/upper';
import { forgetWatch, stepWatch } from './watch';
import { forgetWeddings, keepWeddings, stepWeddings } from './wedding';
import { forgetSweep, keepSweep, stepSweep } from './sweep';
import { keepStorks } from './storks';
import { forgetPost, keepPost, stepPost } from './post';
import { folk, greet, homeOf, isHere, meet, mount } from './people';
import { forgetHerds, herds as flocks, startle, stepHerds } from './herds';

/** Everyone in the landscape. Nothing here is saved: the village says who there should be. */
export let beings: Being[] = [];

let wait = Infinity,
  known = '',
  /** whose number `moved` was then */
  seen = -1,
  snowy = false,
  /** and how much of what comes and goes with the year had done so */
  come = -1;
/** The village may have changed. While something is being drawn it does so all the time, so wait until it is quiet. */
export const unsettle = () => void (wait = 0.3);
/** All that is built, which is all that matters to those who live there */
const sign = () => JSON.stringify({ ...st, trees: st.trees.length, cut: st.cut.length }) + version.join();
/** The year went on a little: only the animals that come and go with it are others than they were */
function turned() {
  const { herds, things } = world,
    old = new Map(beings.filter((b) => !b.leaving).map((b) => [b.id, b])),
    own = (b: Being) => b.id.startsWith('sk') || /^s\d/.test(b.id),
    now = [
      ...keepStorks(old),
      ...flocks(
        herds,
        things,
        old,
        beings.filter((b) => !b.leaving && homeOf(b)),
      ),
    ],
    ids = new Set(now.map((b) => b.id)),
    gone = beings.filter((b) => own(b) && (b.leaving || !ids.has(b.id)));
  for (const b of gone) b.leaving = true;
  // what hangs across the streets does so for a part of the winter
  const lines = keepGarlands();
  beings = [...beings.filter((b) => !own(b) && !lines.includes(b)), ...lines, ...now, ...gone];
}
/** Some may move in and others leave */
export function settle() {
  wait = Infinity;
  const sig = sign(),
    cold = run.winter === snowy;
  if (sig === known && moved === seen && cold) {
    if (come !== passed(run.year)) turned();
    come = passed(run.year);
    return;
  }
  come = passed(run.year);
  snowy = run.winter;
  // when it is only that somebody moved in or out, all the ways are as they were
  const same = sig === known;
  known = sig;
  seen = moved;
  const { place, herds, things } = world,
    old = new Map(beings.filter((b) => !b.leaving).map((b) => [b.id, b]));
  if (!same) {
    chart(plans, place.forts);
    chartStops();
    const wall = (d: { x: number; z: number; a: number }, k: number): Door['by'] => [
      d.x + Math.sin(d.a) * k,
      d.z + Math.cos(d.a) * k,
    ];
    hangHigh([
      ...[...decks.values()].flat(),
      ...place.forts.flatMap((f) => f.doors.map((d) => ({ into: wall(d, -0.5), by: wall(d, 0.5), y: d.y }))),
    ]);
  }
  const moving = chartFun(old),
    // before people make plans that go there
    set = [...keepHay(herds, same), ...keepLeaves(), ...keepBonfire(), ...keepBazaar(), ...keepBathing(same)];
  set.push(...keepShovel(same), ...keepSledges(same));
  const living = folk(place, things, old, herds),
    now = [
      ...moving,
      ...living,
      ...visitors(),
      ...keepPassers(),
      ...keepToys(),
      ...keepRugs(),
      ...set,
      ...keepSites(),
      ...keepCarts(),
      ...keepCoaches(),
      ...keepWork(),
      ...keepTrades(),
      ...pets(old, living.filter(isHere)),
      ...keepChurch(things, old),
      ...keepWash(),
      ...keepGarlands(),
      ...keepWeddings(),
      ...keepSweep(old),
      ...keepStorks(old),
      ...keepPost(things),
      ...flocks(herds, things, old, living),
      ...keepTeams(living),
      ...fowl(old),
      ...wildlife(old),
      ...guards(place.forts, things, old),
    ],
    ids = new Set(now.map((b) => b.id)),
    gone = beings.filter((b) => b.leaving || !ids.has(b.id));
  for (const b of gone) b.leaving = true;
  beings = [...now, ...gone];
  const was = [...dark].join();
  dark.clear();
  // others may still keep the shop below
  for (const h of homes) if (empty(h.s) && !stores.some((s) => s.h.s === h.s && s.staff)) dark.add(h.s);
  if ([...dark].join() !== was) lights++;
}
/** A new number each time the light has gone on or out in a house for good */
export let lights = 0;
/** Everyone is gone at once, as when we go to another village */
export function forgetBeings() {
  beings = [];
  dark.clear();
  known = '';
  forgetVisitors();
  forgetPassers();
  forgetToys();
  forgetRugs();
  forgetHay();
  forgetLeaves();
  forgetBonfire();
  forgetBazaar();
  forgetShovel();
  forgetSledges();
  forgetGarlands();
  forgetBathing();
  forgetSites();
  forgetCarts();
  forgetMovers();
  forgetCoaches();
  forgetGoods();
  forgetWork();
  forgetTrades();
  forgetHerds();
  forgetTeams();
  forgetChurch();
  forgetWash();
  forgetSills();
  forgetDoors();
  forgetWatch();
  forgetWeddings();
  forgetSweep();
  forgetPost();
}
export function stepLife(dt: number) {
  const was = moved;
  stepGoods(dt);
  if (was !== moved) unsettle();
  if (wait === Infinity && come !== passed(run.year)) unsettle();
  if ((wait -= dt) <= 0) settle();
  arrive(dt, beings);
  stepPassers(beings, dt);
  beings = live(beings, dt);
  stepFun(beings, dt, run.time);
  stepToys(beings, dt);
  stepRugs(beings, dt);
  stepHay(beings, dt);
  stepLeaves(beings, dt);
  stepBonfire(beings, dt);
  stepBazaar(beings, dt);
  stepShovel(beings, dt);
  stepSledges(beings, dt);
  stepGarlands(beings, dt);
  stepBathing(beings);
  stepSites(beings, dt);
  stepMovers();
  stepCarts(beings, dt);
  stepCoaches(beings, dt);
  stepWork(beings, dt);
  stepTrades(dt);
  stepHerds(dt);
  stepTeams(beings, dt);
  stepChurch(beings, dt);
  stepSills(dt);
  stepWatch(dt);
  stepDoors(beings, dt);
  stepWash(beings, dt);
  stepWeddings(beings, dt, chapels());
  stepSweep(beings, dt);
  stepPost(beings, dt);
  mount(beings);
  meet(beings, dt);
  wary(beings, dt);
  stepIndoors(beings, dt);
}
/** A tap on the ground. True when it was for someone. */
export function poke(x: number, z: number) {
  if (greet(beings, x, z)) return true;
  startle(beings, x, z);
  shoo(beings, x, z);
  scatter(beings, x, z, 1.4);
  return false;
}
