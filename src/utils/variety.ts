export const PERFORMER_GAP = 5;
export const MAX_HELD = 16;
const MAX_HISTORY = 30;

export function postsSince(performers: string[], history: string[][]): number {
  if (performers.length === 0) return Infinity;
  for (let back = 1; back <= history.length; back++) {
    const shown = history[history.length - back];
    if (performers.some((id) => shown.includes(id))) return back - 1;
  }
  return Infinity;
}

export function spreadPerformers<T>(
  held: T[],
  incoming: T[],
  performersOf: (item: T) => string[],
  history: string[][],
  last = false,
): { show: T[]; held: T[]; history: string[][] } {
  const left = [...held, ...incoming];
  const seen = [...history];
  const show: T[] = [];
  const take = (index: number) => {
    const [item] = left.splice(index, 1);
    show.push(item);
    seen.push(performersOf(item));
  };
  for (let index = left.findIndex((item) => postsSince(performersOf(item), seen) >= PERFORMER_GAP); index >= 0 && show.length < incoming.length;
    index = left.findIndex((item) => postsSince(performersOf(item), seen) >= PERFORMER_GAP)) {
    take(index);
  }
  const minimum = last || incoming.length === 0 ? Infinity : Math.ceil(incoming.length / 2);
  while (left.length > 0 && (show.length < minimum || left.length > MAX_HELD)) {
    let best = 0;
    let bestGap = -1;
    left.forEach((item, i) => {
      const gap = postsSince(performersOf(item), seen);
      if (gap > bestGap) {
        best = i;
        bestGap = gap;
      }
    });
    take(best);
  }
  return { show, held: left, history: seen.slice(-MAX_HISTORY) };
}
