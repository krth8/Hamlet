/** What people use a house for, in House.u. Missing: what it was given when it was built, in House.t. */
export const BARN = 1,
  PUB = 2,
  SHOP = 3,
  BAKERY = 4,
  SMITHY = 5,
  MILL = 6,
  FISHER = 7,
  CHAPEL = 8,
  HOME = 9,
  /** the great tower of a castle */
  KEEP = 10,
  FLORIST = 11,
  WEAVER = 12,
  POTTER = 13,
  JOINER = 14,
  /** where travellers sleep */
  INN = 15;
/**
 * What a part of a castle looks like, in House.f. Those from before have none, and are a whole castle by themselves: a
 * great tower with turrets. The others are plain, to be put together by hand.
 */
export const GREAT = 0,
  BLOCK = 1,
  HALL = 2;
/** Where one sits down with a drink */
export const isPub = (use: number) => use === PUB || use === INN;
/** Those with something standing outside for people to gather at */
export const TRADES = [PUB, SHOP, BAKERY, SMITHY, MILL, FISHER, FLORIST, WEAVER, POTTER, JOINER, INN];
