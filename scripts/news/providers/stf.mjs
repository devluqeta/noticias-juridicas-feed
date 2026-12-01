import { SOURCE_INFO, validateOfficialUrl } from '../../../src/lib/news/validation.ts';
import { isPrevidenciarioNews } from '../../../src/lib/news/categories.ts';
import {
  buildNewsItem,
  extractCleanText,
  fetchFeedWithRetry,
  parseOfficialFeed,
} from './shared.mjs';

const IGNORED_CATEGORIES = new Set(['Banners Novo Portal', 'PUBLICADO', 'ATIVO', 'SEM DESTAQUE']);
const STF_SEARCH_TERMS = ['aposentadoria', 'INSS'];

export function normalizeStfFeedItems(feed, limit = 15) {
  const items = [];
  for (const entry of feed.items ?? []) {
    const categories = Array.isArray(entry.categories) ? entry.categories : [];
    const rawDesc = entry.contentSnippet || entry.description || entry.contentEncoded || entry.content || '';
    const cleanBody = extractCleanText(rawDesc, 260);
    const isBannerOnly =
      categories.includes('Banners Novo Portal') &&
      (!cleanBody || /^https?:\/\//i.test(cleanBody));
    if (isBannerOnly) continue;

    const tags = categories.filter((c) => !IGNORED_CATEGORIES.has(c));
    const item = buildNewsItem({
      source: 'STF',
      id: entry.guid || entry.link,
      title: entry.title,
      description: /^https?:\/\//i.test(cleanBody) ? '' : rawDesc,
      originalUrl: entry.link,
      publishedAt: entry.pubDate || entry.isoDate,
      tags,
    });
    if (item) items.push(item);
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchStfPrevidenciarioSearch() {
  const collected = [];
  for (const term of STF_SEARCH_TERMS) {
    try {
      const url = `https://noticias.stf.jus.br/wp-json/wp/v2/posts?per_page=10&search=${encodeURIComponent(term)}`;
      const safeUrl = validateOfficialUrl(url, 'STF');
      if (!safeUrl) continue;
      const response = await fetch(safeUrl, {
        headers: { 'User-Agent': 'VaniaVazarinEndoAdvocacia-NewsSync/1.0' },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) continue;
      const posts = await response.json();
      if (!Array.isArray(posts)) continue;
      for (const post of posts) {
        const item = buildNewsItem({
          source: 'STF',
          id: post.guid?.rendered || post.link,
          title: post.title?.rendered,
          description: post.excerpt?.rendered || post.content?.rendered || '',
          originalUrl: post.link,
          publishedAt: post.date_gmt ? post.date_gmt + 'Z' : post.date,
          updatedAt: post.modified_gmt ? post.modified_gmt + 'Z' : post.modified,
          tags: [],
        });
        if (item && isPrevidenciarioNews(item)) {
          collected.push(item);
        }
      }
    } catch {
      // Optional thematic search fallback; ignore transient errors and preserve RSS items.
    }
  }
  return collected;
}

export async function fetchStfNews({ etag = null, lastModified = null, limit = 15 } = {}) {
  const result = await fetchFeedWithRetry(SOURCE_INFO.STF.feedUrl, 'STF', {
    etag,
    lastModified,
  });
  const thematic = await fetchStfPrevidenciarioSearch();

  if (result.notModified && thematic.length === 0) {
    return { status: 'not_modified', items: [], etag: result.etag, lastModified: result.lastModified };
  }

  const rssItems = result.notModified
    ? []
    : normalizeStfFeedItems(await parseOfficialFeed(result.xml), limit);

  return {
    status: 'ok',
    items: [...thematic, ...rssItems],
    etag: result.etag,
    lastModified: result.lastModified,
  };
}
