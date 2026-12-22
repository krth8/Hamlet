import { type Land, setLand, wildGrid } from './wild';

export interface Wanted {
  t: number;
  land: Land;
  at: Parameters<typeof wildGrid>;
}
/** Works out the wild landscape of a tile away from the main thread. */
onmessage = (e: MessageEvent<Wanted>) => {
  setLand(e.data.land);
  const ground = wildGrid(...e.data.at);
  postMessage({ t: e.data.t, land: e.data.land, ground }, { transfer: [ground.buffer] });
};
