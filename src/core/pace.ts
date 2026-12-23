/** Says which of the screen's frames to draw so that there are about `most` a second, whatever the screen's own speed */
export function pacer(most: number) {
  // a hair quicker, so that a screen of just that speed never misses one
  const long = 1000 / (most + 1);
  let due = 0;
  return (now: number) => {
    if (now < due - 2) return false;
    // a late frame is not caught up with later
    due = Math.max(due + long, now + long - 4);
    return true;
  };
}
