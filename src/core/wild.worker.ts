import { wildGrid } from './wild';

export interface Wanted {
  t: number;
  at: Parameters<typeof wildGrid>;
}
/** Works out the wild landscape of a tile away from the main thread. */
onmessage = (e: MessageEvent<Wanted>) => {
  const ground = wildGrid(...e.data.at);
  postMessage({ t: e.data.t, ground }, { transfer: [ground.buffer] });
};
