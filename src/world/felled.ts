import type { Tree } from '../core/types';

/**
 * Trees that woodcutters have taken, until they have grown up again: the number of a wild one, or where a planted one
 * stands. The village itself keeps them all, so nothing is lost when it is saved.
 */
export const felled = new Set<number | string>();
export const keyOf = (t: Tree) => t[0] + ',' + t[1];
/** Those that grew by themselves */
export const felledWild = () => [...felled].filter((k): k is number => typeof k === 'number');
