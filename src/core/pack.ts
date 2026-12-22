/**
 * Heights as text. Most ground is untouched or smooth, so each number is stored as its difference from the one before,
 * small numbers take one byte and runs of zeros take two or three.
 */
export function pack(values: ArrayLike<number>): string {
  const out: number[] = [];
  const write = (v: number) => {
    for (; v > 127; v = Math.floor(v / 128)) out.push((v % 128) + 128);
    out.push(v);
  };
  let last = 0,
    zeros = 0;
  const flush = () => {
    if (zeros) (write(0), write(zeros));
    zeros = 0;
  };
  for (let i = 0; i < values.length; i++) {
    const d = values[i]! - last;
    last = values[i]!;
    if (!d) zeros++;
    else {
      flush();
      write(d > 0 ? d * 2 : -d * 2 - 1);
    }
  }
  flush();
  let text = '';
  for (let i = 0; i < out.length; i += 8192) text += String.fromCharCode(...out.slice(i, i + 8192));
  return btoa(text);
}
export function unpack(text: string, length: number): Int32Array {
  const bytes = atob(text),
    out = new Int32Array(length);
  let at = 0;
  const read = () => {
    let v = 0;
    for (let m = 1; ; m *= 128) {
      const b = bytes.charCodeAt(at++);
      v += (b & 127) * m;
      if (!(b & 128)) return v;
    }
  };
  for (let i = 0, last = 0; i < length && at < bytes.length;) {
    const v = read();
    if (v) out[i++] = last += v & 1 ? -(v + 1) / 2 : v / 2;
    else for (let n = read(); n > 0 && i < length; n--) out[i++] = last;
  }
  return out;
}
