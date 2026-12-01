import { URLSearchParams } from 'node:url';
import { load } from 'cheerio';
import { SOURCE_INFO, validateOfficialUrl } from '../../../src/lib/news/validation.ts';
import { isPrevidenciarioNews } from '../../../src/lib/news/categories.ts';
import { buildNewsItem, fetchFeedWithRetry, parseOfficialFeed } from './shared.mjs';

const TRF3_SEARCH_TERMS = ['aposentadoria', 'INSS'];

export function normalizeTrf3FeedItems(feed, limit = 15) {
  const items = [];
  for (const entry of feed.items ?? []) {
    const rawDesc = entry.content || entry.contentSnippet || entry.summary || '';
    const item = buildNewsItem({
      source: 'TRF3',
      id: entry.id || entry.link,
      title: entry.title,
      description: rawDesc,
      originalUrl: entry.link || entry.id,
      publishedAt: entry.pubDate || entry.isoDate || entry.updated,
      updatedAt: entry.updated || entry.isoDate,
      tags: Array.isArray(entry.categories) ? entry.categories : [],
      baseUrl: 'https://web.trf3.jus.br/',
    });
    if (item) items.push(item);
    if (items.length >= limit) break;
  }
  return items;
}

async function fetchTrf3PrevidenciarioSearch() {
  const collected = [];
  const searchUrl = validateOfficialUrl('https://web.trf3.jus.br/noticias/Pesquisa', 'TRF3');
  if (!searchUrl) return collected;

  for (const term of TRF3_SEARCH_TERMS) {
    try {
      const body = new URLSearchParams({
        Tipo: 'Noticia',
        NumeroPagina: '1',
        BuscaLivre: term,
      });
      const response = await fetch(searchUrl, {
        method: 'POST',
        headers: {
          'User-Agent': 'VaniaVazarinEndoAdvocacia-NewsSync/1.0',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) continue;
      const html = await response.text();
      const $ = load(html);
      $('a[href*="/noticias/Noticiar/Exibir/"]').each((_, el) => {
        const href = $(el).attr('href');
        const rawText = $(el).text().replace(/\s+/g, ' ').trim();
        const match = rawText.match(/^(\d{2}\/\d{2}\/\d{4})\s+(.+)$/);
        if (!href || !match) return;
        const [, dateBr, title] = match;
        const item = buildNewsItem({
          source: 'TRF3',
          id: href,
          title,
          originalUrl: href,
          publishedAt: dateBr,
          tags: [],
          baseUrl: 'https://web.trf3.jus.br/',
        });
        if (item && isPrevidenciarioNews(item)) {
          collected.push(item);
        }
      });
    } catch {
      // Optional thematic search; preserve Atom feed items on transient error.
    }
  }
  return collected;
}

export async function fetchTrf3News({ etag = null, lastModified = null, limit = 15 } = {}) {
  const result = await fetchFeedWithRetry(SOURCE_INFO.TRF3.feedUrl, 'TRF3', {
    etag,
    lastModified,
  });
  const thematic = await fetchTrf3PrevidenciarioSearch();

  if (result.notModified && thematic.length === 0) {
    return { status: 'not_modified', items: [], etag: result.etag, lastModified: result.lastModified };
  }

  const atomItems = result.notModified
    ? []
    : normalizeTrf3FeedItems(await parseOfficialFeed(result.xml), limit);

  return {
    status: 'ok',
    items: [...thematic, ...atomItems],
    etag: result.etag,
    lastModified: result.lastModified,
  };
}
