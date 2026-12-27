import { BARN, KEEP } from '../core/uses';
import * as U from '../core/uses';
import * as F from '../core/fun';
import * as T from '../core/trades';
import { DAIRY, FARM, FOLD, GROVE, HENS, PATCH, idOf, type Good } from '../core/catalog';
import { type Growth } from '../core/crops';
import type { Need } from '../core/needs';
import { ORCHARD } from '../core/yards';

/** The few words there are in the panels: short, plain, and the same everywhere */

/** What each building is for, in one line, by its number in core/catalog */
export const DOES: Record<number, string> = {
  [FARM]: 'Grows grain for bread and beer',
  [GROVE]: 'Grows fruit for the market',
  [PATCH]: 'Grows vegetables for the market',
  [FOLD]: 'Gives wool for the weaver',
  [DAIRY]: 'Gives milk for the creamery',
  [HENS]: 'Gives eggs for the shop',
  [U.HOME]: 'A family lives here',
  [U.INN]: 'Beds, food and drink for travellers',
  [BARN]: 'Keeps the harvest and the animals',
  [U.BAKERY]: 'Bakes bread out of flour',
  [U.WEAVER]: 'Weaves cloth out of wool',
  [U.POTTER]: 'Makes pots out of clay',
  [U.JOINER]: 'Makes chests out of planks',
  [U.SMITHY]: 'Forges tools out of iron',
  [U.MILL]: 'Grinds grain into flour',
  [U.SHOP]: 'Sells food and things for the home',
  [U.FISHER]: 'Sells fish from the fishery',
  [U.FLORIST]: 'Sells flowers in all colours',
  [U.PUB]: 'Beer, wine and good company',
  [U.CHAPEL]: 'A quiet place, with bells on Sundays',
  [KEEP]: 'Stands guard over the village',
  [idOf(F.FISHERY)]: 'Catches fish in the lake',
  [idOf(F.LOGGING)]: 'Fells trees for wood',
  [idOf(F.QUARRY)]: 'Cuts stone out of the hill',
  [idOf(T.HERBS)]: 'Grows herbs for the doctor',
  [idOf(T.HUNTER)]: 'Brings meat and hides from the woods',
  [idOf(T.MINE)]: 'Digs ore out of the mountain',
  [idOf(T.WINDMILL)]: 'Grinds grain into flour with the wind',
  [idOf(T.WATERMILL)]: 'Grinds grain into flour with the stream',
  [idOf(T.BREWERY)]: 'Brews beer out of malt and hops',
  [idOf(T.CHARCOAL)]: 'Burns wood into charcoal',
  [idOf(T.SMELTER)]: 'Melts ore into iron',
  [idOf(T.CARTWRIGHT)]: 'Builds the carts that goods travel in',
  [idOf(T.BOATYARD)]: 'Builds boats out of planks',
  [idOf(T.STOREHOUSE)]: 'Keeps what others have made too much of',
  [idOf(T.MARKET)]: 'Sells what the farms have brought',
  [idOf(T.DOCTOR)]: 'Heals the sick with herbs',
  [idOf(T.HOSPITAL)]: 'Beds and care for many who are sick',
  [idOf(T.SCHOOL)]: 'Teaches the children to read',
  [idOf(T.LIBRARY)]: 'Books for all who like to read',
  [idOf(T.HARBOUR)]: 'Ships bring goods from far away',
  [idOf(T.CARTER)]: 'Carts that take goods from place to place',
  [idOf(T.STOP)]: 'The coach takes people to the next stop',
  [idOf(T.BARRACKS)]: 'Home of the guards, who keep all safe',
  [idOf(T.LOOKOUT)]: 'Somebody up here sees all that comes',
  [idOf(T.HOPS)]: 'Grows hops for the brewery',
  [idOf(T.MALTHOUSE)]: 'Makes malt out of grain',
  [idOf(T.APIARY)]: 'The bees make honey and wax',
  [idOf(T.VINEYARD)]: 'Grows grapes for wine',
  [idOf(T.WINERY)]: 'Makes wine out of grapes',
  [idOf(T.CREAMERY)]: 'Makes cheese out of milk',
  [idOf(T.CLAYPIT)]: 'Digs clay for the potter',
  [idOf(T.COOPER)]: 'Makes barrels out of planks',
  [idOf(T.SAWMILL)]: 'Saws wood into planks',
  [idOf(T.TANNERY)]: 'Makes leather out of hides',
  [idOf(T.SHOEMAKER)]: 'Makes shoes out of leather',
  [idOf(T.TAILOR)]: 'Sews clothes out of cloth',
  [idOf(T.CHANDLER)]: 'Makes candles out of beeswax',
  [idOf(T.GLASSWORKS)]: 'Blows glass out of stone and fire',
  [idOf(T.THEATRE)]: 'Songs when it is small, plays when large',
  [idOf(T.TOWNHALL)]: 'Where the village is looked after',
  [idOf(T.POST)]: 'Letters come and go from here',
  [idOf(T.FIREHOUSE)]: 'Ready with water if there is a fire',
  [idOf(T.WASHHOUSE)]: 'Clean clothes, and the latest news',
  [idOf(F.CAMP)]: 'Tents around a fire, for a night outdoors',
  [idOf(F.PLAYGROUND)]: 'Swings and games for the children',
  [idOf(F.PICNIC)]: 'A blanket and a basket in the grass',
  [idOf(F.JETTY)]: 'For a swim on a warm day',
  [idOf(F.ARCHERY)]: 'Bows, arrows and a target to hit',
  [idOf(F.MAYPOLE)]: 'Ribbons, and dancing all around it',
  [idOf(T.CAROUSEL)]: 'Wooden horses that go round and round',
  [idOf(T.FOUNTAIN)]: 'Cool water, and a seat beside it',
  [idOf(T.PAVILION)]: 'The band plays here in the evenings',
  [idOf(T.SKITTLES)]: 'Roll the ball and knock them down',
  [idOf(T.BALLOON)]: 'Up to see the village from above',
  [idOf(T.MAZE)]: 'Easy to get in, harder to get out',
  [idOf(T.BATH)]: 'Hot water and steam for tired bones',
};
/** What becomes of a pasture, in the order of HERDS */
export const PASTURES = [
  'Flowers and butterflies, and nothing to do',
  'Sheep, with wool for the weaver',
  'Cows, with milk for the creamery',
  'Pigs, goats, and hens that lay eggs',
  'Horses that pull the plough',
  'Rest in peace',
];

/** What stands under a picture is as short as it can be */
const SHORT: Record<string, string> = {
  'Flower shop': 'Flowers',
  "Hunter's lodge": 'Hunter',
  'Logging camp': 'Logging',
  'Charcoal kiln': 'Kiln',
  'Stop for the coach': 'Coach stop',
  'Music pavilion': 'Pavilion',
  'Bathing jetty': 'Jetty',
  'Kitchen garden': 'Vegetables',
  'Herb garden': 'Herbs',
  'Hop garden': 'Hops',
  Vineyard: 'Grapes',
  Apiary: 'Bees',
  Field: 'Grain',
  'Whatever suits the place': 'Any',
  'Castle wall': 'Wall',
  'Square tower': 'Square',
  'Domed tower': 'Dome',
  'Great tower': 'Great tower',
  'Flower meadow': 'Meadow',
  'Sheep farm': 'Sheep',
  'Dairy farm': 'Cows',
  'Smallholding with pigs, goats and hens': 'Small farm',
  'Horses for the plough': 'Horses',
  'Plain house': 'Plain',
  'Roof that sweeps down': 'Long roof',
  'Stepped gable': 'Stepped',
  'Corner turret': 'Turret',
  'Rooms on posts': 'On posts',
  'Path that suits the place': 'Any path',
  'Bridge that suits the place': 'Any bridge',
  'Hanging bridge, for those on foot': 'Hanging',
  'Fence that suits the place': 'Any fence',
  'Leafy trees': 'Leafy',
  'Autumn trees': 'Autumn',
  'Trees in blossom': 'Blossom',
  'Mixed trees': 'Mixed',
  'Raw materials': 'Raw',
  'Crafts: something new out of raw materials': 'Crafts',
  'Shops and services': 'Shops',
};
export const short = (name: string) => SHORT[name] ?? name;

/** The needs, as they are called beside a bar. In a sentence they are what is missing, see WANTS. */
export const NEEDS_ARE: Record<Need, string> = {
  food: 'Food',
  heat: 'Warmth',
  drink: 'Beer and wine',
  wares: 'Household',
  fun: 'Fun',
  faith: 'Church',
  health: 'Health',
  learning: 'Learning',
  travel: 'Travel',
  deliveries: 'Deliveries',
  safety: 'Safety',
};
/** Those one counts, and does not weigh */
const MANY = new Set<Good>([
  'greens',
  'herbs',
  'eggs',
  'pots',
  'chests',
  'tools',
  'hops',
  'grapes',
  'barrels',
  'planks',
  'hides',
  'shoes',
  'clothes',
  'candles',
]);
/** How much there is of something, from 0 to 1 */
export const enough = (g: Good, name: string, share: number) =>
  (share >= 0.55 ? 'Plenty of ' : share >= 0.2 ? 'Some ' : MANY.has(g) ? 'Few ' : 'Little ') +
  name.toLowerCase() +
  (share < 0.2 ? ' yet' : '');
/** a, b and c */
/** How busy it is somewhere */
export const filled = (share: number) =>
  share < 0.05 ? 'Nobody comes now' : share < 0.4 ? 'Quiet now' : share < 0.75 ? 'Some guests' : 'Busy now';
export const listed = (l: string[]) =>
  l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
/** Some are not one of many */
const BARE = /^(Archery|Skittles)$/;
export const a = (name: string) =>
  (BARE.test(name) ? '' : /^[aeiou]/i.test(name) ? 'an ' : 'a ') + name[0]!.toLowerCase() + name.slice(1);
export const crowd = (grown: number, kids: number) =>
  !grown && !kids
    ? ''
    : listed([
        ...(grown ? [`${grown} grown-up${grown > 1 ? 's' : ''}`] : []),
        ...(kids ? [kids > 1 ? `${kids} children` : 'a child'] : []),
      ]);
export const coins = (n: number) => `${n} coin${Math.abs(n) === 1 ? '' : 's'}`;
/** What the time of the year brings on a field, in an orchard or in a kitchen garden */
export function landNow(k: number, g: Growth) {
  if (k === ORCHARD)
    return g.bloom ? 'In bloom' : g.picked ? (g.picked < 1 ? 'Being picked' : 'At rest') : g.fruit ? 'In fruit' : '';
  if (g.reaped) return g.reaped < 1 ? 'Harvest' : 'At rest';
  if (g.sown < 1) return g.sown ? 'Being sown' : g.tilled ? 'Being ploughed' : 'At rest';
  return g.ripe > 0.7 ? 'Ripe' : 'Growing';
}
