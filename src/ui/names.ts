/** Names a hamlet may be given, put together the way old places got theirs */
const FIRST =
    'Oak Ash Elm Willow Thorn Hazel Alder Birch Fern Heather Bram Mill Stone Fair Long Red White Fox Hart Crow Swan Rook Lamb Otter Wren Honey Amber Mead Winter Summer'.split(
      ' ',
    ),
  LAST = 'bury ford wick field ham stead mere brook dale ley combe well worth bridge hollow marsh ridge'.split(' ');
/** The same number always gives the same name */
export function nameOf(n: number): string {
  // steps that share no factor with the number of names go through them all
  const k = (((n * 211 + 97) % 510) + 510) % 510,
    a = FIRST[k % 30]!,
    b = LAST[Math.floor(k / 30)]!;
  // not the same letter three times over
  return a.endsWith(b[0]!.repeat(2)) ? a + b.slice(1) : a + b;
}
/** One that is not taken */
export function freshName(taken: readonly string[], luck = Math.random): string {
  for (let i = 0; i < 40; i++) {
    const name = nameOf(Math.floor(luck() * 510));
    if (!taken.includes(name)) return name;
  }
  return nameOf(taken.length);
}
/** How long ago, roughly */
export function since(then: number, now = Date.now()): string {
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0),
    days = Math.round((day(now) - day(then)) / 864e5);
  return days <= 0
    ? 'Today'
    : days === 1
      ? 'Yesterday'
      : days < 14
        ? `${days} days ago`
        : new Date(then).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
