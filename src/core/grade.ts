/**
 * How finely the game is drawn, in four grades from low to ultra. The game finds the grade by itself: it goes down when
 * the device cannot keep up, and up again once there has been room to spare, but not until a village is next opened, so
 * that nothing changes before the player's eyes.
 *
 * A tablet or a phone that cannot keep 50 frames a second is first given 30 even ones at the same grade, without light
 * from windows and the like. That looks better than a coarser picture, and keeps it cooler.
 */
export const LOW = 0,
  MIDDLE = 1,
  HIGH = 2,
  ULTRA = 3;
/** What is kept of it from one time to the next */
export interface Kept {
  /** the grade the player wants, or -1 to leave it to the game */
  pick: number;
  /** the grade the game found */
  at: number;
  /** there was room to spare the last time */
  room: boolean;
  /** the lowest grade that was too much, and how many more times to open a village before it is tried again */
  over: number;
  wait: number;
}
/** Milliseconds between frames that are too many, those that are as good as can be, and the work of one with room to spare */
const SLOW = 20,
  GOOD = 17.8,
  EASY = 9,
  LONG = 40,
  /** the same two where only 30 a second are drawn */
  SLOW_CALM = 40,
  LONG_CALM = 60,
  /** frames before anything is judged, and more of them when a village has just been opened and all is made ready */
  FEW = 60,
  FIRST = 240,
  /** seconds in a row that it must be too slow */
  LASTS = 3,
  /** times to open a village before a grade that was too much is tried again */
  AGAIN = 6;

export class Grader {
  private frames = 0;
  private average = 0;
  private work = 0;
  /** seconds with room to spare */
  private easy = 0;
  /** and too slow */
  private slow = 0;
  /** 30 frames a second are enough, until a village is next opened */
  calm = false;
  /**
   * `patience`: how many seconds there must be room, which is long where the device grows warm. `rests`: it is given 30
   * frames a second before a lower grade.
   */
  constructor(
    readonly kept: Kept,
    private patience: number,
    private rests = false,
  ) {}
  get grade() {
    return this.kept.pick < 0 ? this.kept.at : this.kept.pick;
  }
  /** Milliseconds between frames, of late */
  get pace() {
    return this.average;
  }
  /** A village is opened */
  open() {
    const k = this.kept;
    if (k.pick < 0 && k.room && k.at < ULTRA && (k.at + 1 < k.over || --k.wait <= 0)) {
      k.at++;
      if (k.at >= k.over) k.over = ULTRA + 1;
    }
    k.room = this.calm = false;
    this.again(FIRST);
  }
  /** The player wants this one, or -1 for whatever the game finds */
  choose(pick: number) {
    this.kept.pick = pick;
    this.calm = false;
    this.again();
  }
  /** Judge from now on, once so many frames have gone by */
  again(after = FEW) {
    this.frames = -after;
    this.average = this.easy = this.slow = 0;
  }
  /**
   * A frame came `ms` after the last. `work` is how long it took to work out and draw, or 0 where nobody knows. Gives
   * -1 when it is too slow at this grade, 1 when it has just turned out that there is room to spare, and 0 otherwise.
   */
  frame(ms: number, work = 0): -1 | 0 | 1 {
    // one long wait, while a house is built, is not a slow device
    const wait = Math.min(ms, this.calm ? LONG_CALM : LONG);
    this.average = this.average ? this.average * 0.95 + wait * 0.05 : wait;
    this.work = this.work && work ? this.work * 0.97 + work * 0.03 : work;
    if (++this.frames < 0) return 0;
    const k = this.kept;
    this.slow = this.average < (this.calm ? SLOW_CALM : SLOW) ? 0 : this.slow + wait / 1000;
    if (this.slow > LASTS) {
      this.again();
      k.room = false;
      if (this.rests && !this.calm) {
        this.calm = true;
        return -1;
      }
      if (k.pick >= 0) return 0;
      if (k.at > LOW) {
        k.over = k.at--;
        k.wait = AGAIN;
      }
      return -1;
    }
    // a quick screen that is kept up with tells as much as the work does
    const spare = this.average < EASY || (this.average < GOOD && this.work > 0 && this.work < EASY);
    this.easy = spare ? this.easy + ms / 1000 : Math.max(0, this.easy - ms / 500);
    if (k.room || this.easy < this.patience) return 0;
    k.room = true;
    return 1;
  }
}
