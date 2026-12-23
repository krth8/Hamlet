/**
 * Says which of the screen's frames to draw so that there are about `most` a second. The screen's own speed is found
 * from how often it asks. Where an even share of its frames comes close to `most`, that share is drawn, for it looks
 * smoother: 72 of 144, or 55 of 165.
 */
export function pacer(most: number) {
  // a hair quicker, so that a screen of just that speed never misses one
  const usual = 1000 / (most + 1),
    waits: number[] = [];
  let long = usual,
    /** how much of a delay is made up for: more when the frames have to take turns */
    slack = 4,
    due = 0,
    last = 0;
  return (now: number) => {
    if (last) waits.push(now - last);
    last = now;
    if (waits.length === 60) {
      // a frame that is slow to draw makes the screen wait, so only the short waits tell its speed
      const least = waits.sort((a, b) => a - b)[12]!,
        short = waits.filter((w) => w > least * 0.6 && w < least * 1.4),
        tick = short.reduce((a, b) => a + b) / short.length,
        share = tick * Math.max(1, Math.round(1000 / most / tick)),
        rate = 1000 / share;
      const even = rate > most * 0.9 && rate < most * 1.25;
      long = even ? Math.min(share, usual * 1.1) : usual;
      slack = even ? 3 : 4;
      waits.length = 0;
    }
    if (now < due - 2) return false;
    due = Math.max(due + long, now + long - slack);
    return true;
  };
}
