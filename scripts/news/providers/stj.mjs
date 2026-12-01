import { SOURCE_INFO } from '../../../src/lib/news/validation.ts';
import { isPrevidenciarioNews } from '../../../src/lib/news/categories.ts';
import { buildNewsItem, fetchFeedWithRetry, parseOfficialFeed } from './shared.mjs';

export function normalizeStjFeedItems(feed, limit = 15) {
  const previdenciario = [];
  const general = [];
  for (const entry of feed.items ?? []) {
    const rawDesc = entry.contentSnippet || entry.description || entry.contentEncoded || entry.content || '';
    const item = buildNewsItem({
      source: 'STJ',
      id: entry.guid || entry.link,
      title: entry.title,
      description: rawDesc,
      originalUrl: entry.link || entry.guid,
      publishedAt: entry.pubDate || entry.isoDate,
      tags: Array.isArray(entry.categories) ? entry.categories : [],
    });
    if (!item) continue;
    if (isPrevidenciarioNews(item)) {
      previdenciario.push(item);
    } else if (general.length < limit) {
      general.push(item);
    }
  }
  return [...previdenciario, ...general];
}

export async function fetchStjNews({ etag = null, lastModified = null, limit = 15 } = {}) {
  const result = await fetchFeedWithRetry(SOURCE_INFO.STJ.feedUrl, 'STJ', {
    etag,
    lastModified,
  });
  if (result.notModified) {
    return { status: 'not_modified', items: [], etag: result.etag, lastModified: result.lastModified };
  }
  const feed = await parseOfficialFeed(result.xml);
  return {
    status: 'ok',
    items: normalizeStjFeedItems(feed, limit),
    etag: result.etag,
    lastModified: result.lastModified,
  };
}
