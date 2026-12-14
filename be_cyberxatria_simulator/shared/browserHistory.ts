type History = { history: string[]; index: number; liveHistory?: boolean[] };
type Navigation = { index?: number; reload?: boolean };

export function commitBrowserHistory(tab: History, url: string, live: boolean, options: Navigation) {
  const index = options.index ?? tab.index;
  const modes = tab.liveHistory ?? tab.history.map(() => false);
  if (options.reload || options.index !== undefined || (tab.history[index] === url && modes[index] === live)) {
    return {
      index,
      history: tab.history.map((entry, offset) => offset === index ? url : entry),
      liveHistory: modes.map((entry, offset) => offset === index ? live : entry),
    };
  }
  return {
    index: index + 1,
    history: [...tab.history.slice(0, index + 1), url],
    liveHistory: [...modes.slice(0, index + 1), live],
  };
}
