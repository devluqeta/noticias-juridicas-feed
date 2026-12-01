import { setTimeout as delay } from 'node:timers/promises';
import Parser from 'rss-parser';
import { load } from 'cheerio';
import {
  assertSafeXml,
  MAX_RESPONSE_BYTES,
  sanitizePlainText,
  validateOfficialUrl,
} from '../../../src/lib/news/validation.ts';
import { parseOfficialDate } from '../../../src/lib/news/normalize.ts';
import { classifyNewsCategories } from '../../../src/lib/news/categories.ts';

const parser = new Parser({
  timeout: 15000,
  customFields: {
    item: [
      ['content:encoded', 'contentEncoded'],
      ['updated', 'updated'],
    ],
  },
});

const USER_AGENT = 'VaniaVazarinEndoAdvocacia-NewsSync/1.0';

export function extractCleanText(html, maxLength = 260) {
  if (!html || typeof html !== 'string') return '';
  const $ = load(html);
  $('script, style, iframe, object, embed, svg, noscript').remove();
  return sanitizePlainText($.root().text(), maxLength);
}

export async function fetchFeedWithRetry(
  url,
  source,
  { etag = null, lastModified = null, timeoutMs = 25000, maxRetries = 2 } = {},
) {
  const safeUrl = validateOfficialUrl(url, source);
  if (!safeUrl) {
    throw new Error(`URL oficial inválida para ${source}.`);
  }

  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      await delay(1000 * 2 ** (attempt - 1));
    }
    try {
      const headers = {
        'User-Agent': USER_AGENT,
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.8',
      };
      if (etag) headers['If-None-Match'] = etag;
      if (lastModified) headers['If-Modified-Since'] = lastModified;

      const response = await fetch(safeUrl, {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });

      const finalUrl = validateOfficialUrl(response.url || safeUrl, source);
      if (!finalUrl) {
        throw new Error(`Redirecionamento fora do domínio oficial para ${source}.`);
      }

      if (response.status === 304) {
        return {
          notModified: true,
          etag: response.headers.get('etag') ?? etag,
          lastModified: response.headers.get('last-modified') ?? lastModified,
        };
      }

      if (!response.ok) {
        if (response.status >= 500 || response.status === 429) {
          throw new Error(`HTTP ${response.status}`);
        }
        throw new Error(`HTTP ${response.status} (não recuperável)`);
      }

      const contentLength = Number(response.headers.get('content-length') ?? 0);
      if (contentLength > MAX_RESPONSE_BYTES) {
        throw new Error('Resposta excede o limite de tamanho permitido.');
      }

      const text = await response.text();
      assertSafeXml(text);

      return {
        notModified: false,
        xml: text,
        etag: response.headers.get('etag'),
        lastModified: response.headers.get('last-modified'),
      };
    } catch (error) {
      lastError = error;
      if (error instanceof Error && error.message.includes('não recuperável')) {
        break;
      }
    }
  }
  throw lastError ?? new Error(`Falha ao consultar ${source}.`);
}

export async function parseOfficialFeed(xml) {
  assertSafeXml(xml);
  return parser.parseString(xml);
}

export function buildNewsItem({
  source,
  id,
  title,
  description,
  originalUrl,
  publishedAt,
  updatedAt,
  tags = [],
  baseUrl,
}) {
  const safeUrl = validateOfficialUrl(originalUrl, source, baseUrl);
  const cleanTitle = sanitizePlainText(title, 220);
  const isoPublished = parseOfficialDate(publishedAt);
  if (!safeUrl || !cleanTitle || !isoPublished) return null;

  const cleanDescription = description ? extractCleanText(description, 260) : undefined;
  const cleanTags = [
    ...new Set(
      tags
        .map((tag) => sanitizePlainText(tag, 48))
        .filter(Boolean),
    ),
  ].slice(0, 6);
  const isoUpdated = updatedAt ? parseOfficialDate(updatedAt) ?? undefined : undefined;
  const categories = classifyNewsCategories(cleanTitle, cleanDescription ?? '', cleanTags);

  return {
    id: sanitizePlainText(id || safeUrl, 240) || safeUrl,
    source,
    title: cleanTitle,
    ...(cleanDescription ? { description: cleanDescription } : {}),
    originalUrl: safeUrl,
    publishedAt: isoPublished,
    ...(isoUpdated ? { updatedAt: isoUpdated } : {}),
    category: categories[0],
    categories,
    tags: cleanTags,
  };
}
