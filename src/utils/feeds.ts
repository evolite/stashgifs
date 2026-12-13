export const MAX_FEEDS = 3;

export function chosenFeeds(feeds: string[] | undefined, defaultFilter: string | undefined): string[] {
  if (feeds && feeds.length > 0) return [...new Set(feeds)].slice(0, MAX_FEEDS);
  const legacy = defaultFilter && defaultFilter !== 'foryou' ? [defaultFilter] : [];
  return ['foryou', ...legacy, 'all'];
}
