/** On its own page the game is kept for when there is no net. Elsewhere, as inside another page, there is nothing to keep. */
export function keep() {
  if (!import.meta.env.PROD || !['https:', 'http:'].includes(location.protocol)) return;
  try {
    if (self === top) navigator.serviceWorker?.register('./sw.js').catch(() => {});
  } catch {
    /* not allowed here */
  }
}
