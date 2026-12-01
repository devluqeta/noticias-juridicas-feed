import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { SOURCE_INFO } from '../../src/lib/news/validation.ts';
import { deduplicateAndSort } from '../../src/lib/news/normalize.ts';
import { isPrevidenciarioNews } from '../../src/lib/news/categories.ts';
import { fetchStjNews } from './providers/stj.mjs';
import { fetchStfNews } from './providers/stf.mjs';
import { fetchTrf3News } from './providers/trf3.mjs';

const DEFAULT_CACHE_PATH = resolve('src/data/news/news.json');

function createEmptySourceMeta(source) {
  const info = SOURCE_INFO[source];
  return {
    source,
    name: info.name,
    portalUrl: info.portalUrl,
    feedUrl: info.feedUrl,
    available: false,
    lastSuccessAt: null,
    lastAttemptAt: null,
    itemCount: 0,
    etag: null,
    lastModified: null,
  };
}

export function createEmptyCache() {
  return {
    schemaVersion: 1,
    lastSyncAt: null,
    lastSuccessfulSyncAt: null,
    totalCount: 0,
    sources: {
      TRF3: createEmptySourceMeta('TRF3'),
      STJ: createEmptySourceMeta('STJ'),
      STF: createEmptySourceMeta('STF'),
    },
    items: [],
  };
}

export async function readNewsCache(cachePath = DEFAULT_CACHE_PATH) {
  try {
    const raw = await readFile(cachePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items)) {
      return parsed;
    }
  } catch {
    // Fallback to empty cache when file does not exist or is unreadable.
  }
  return createEmptyCache();
}

export async function writeNewsCacheAtomic(cache, cachePath = DEFAULT_CACHE_PATH) {
  await mkdir(dirname(cachePath), { recursive: true });
  const tempPath = `${cachePath}.${process.pid}.tmp`;
  await writeFile(tempPath, JSON.stringify(cache, null, 2) + '\n', 'utf8');
  await rename(tempPath, cachePath);
}

export async function syncNews({
  cachePath = DEFAULT_CACHE_PATH,
  limitPerSource = Number(process.env.NEWS_LIMIT_PER_SOURCE ?? 15),
  providers = {
    TRF3: fetchTrf3News,
    STJ: fetchStjNews,
    STF: fetchStfNews,
  },
  now = () => new Date().toISOString(),
} = {}) {
  const previous = await readNewsCache(cachePath);
  const timestamp = now();
  const nextItemsBySource = {
    TRF3: previous.items.filter((item) => item.source === 'TRF3'),
    STJ: previous.items.filter((item) => item.source === 'STJ'),
    STF: previous.items.filter((item) => item.source === 'STF'),
  };

  const nextSources = { ...previous.sources };
  let anySucceeded = false;

  for (const source of ['TRF3', 'STJ', 'STF']) {
    const prevMeta = previous.sources?.[source] ?? createEmptySourceMeta(source);
    try {
      const result = await providers[source]({
        etag: prevMeta.etag ?? null,
        lastModified: prevMeta.lastModified ?? null,
        limit: limitPerSource,
      });

      if (result.status === 'not_modified') {
        anySucceeded = true;
        nextSources[source] = {
          ...prevMeta,
          available: true,
          lastAttemptAt: timestamp,
          lastSuccessAt: timestamp,
          itemCount: nextItemsBySource[source].length,
          etag: result.etag ?? prevMeta.etag ?? null,
          lastModified: result.lastModified ?? prevMeta.lastModified ?? null,
          statusMessage: 'Sem alterações desde a última verificação.',
        };
      } else {
        anySucceeded = true;
        const fresh = result.items ?? [];
        const previousPrevidenciario = nextItemsBySource[source].filter(
          isPrevidenciarioNews,
        );
        const mergedSource = deduplicateAndSort([...fresh, ...previousPrevidenciario]);
        const previdenciarioHistory = mergedSource
          .filter(isPrevidenciarioNews)
          .slice(0, 60);
        const recentGeneral = mergedSource
          .filter((item) => !isPrevidenciarioNews(item))
          .slice(0, limitPerSource);
        const combinedSource = deduplicateAndSort([
          ...previdenciarioHistory,
          ...recentGeneral,
        ]);
        nextItemsBySource[source] = combinedSource;
        nextSources[source] = {
          ...prevMeta,
          available: combinedSource.length > 0,
          lastAttemptAt: timestamp,
          lastSuccessAt: timestamp,
          itemCount: combinedSource.length,
          etag: result.etag ?? null,
          lastModified: result.lastModified ?? null,
          statusMessage:
            combinedSource.length > 0
              ? 'Fonte oficial sincronizada.'
              : 'Nenhum item elegível retornado na última consulta.',
        };
      }
    } catch {
      nextSources[source] = {
        ...prevMeta,
        available: false,
        lastAttemptAt: timestamp,
        itemCount: nextItemsBySource[source].length,
        statusMessage: 'Fonte temporariamente indisponível; mantendo último cache válido.',
      };
    }
  }

  const mergedItems = deduplicateAndSort([
    ...nextItemsBySource.TRF3,
    ...nextItemsBySource.STJ,
    ...nextItemsBySource.STF,
  ]);

  const nextCache = {
    schemaVersion: 1,
    lastSyncAt: timestamp,
    lastSuccessfulSyncAt: anySucceeded ? timestamp : previous.lastSuccessfulSyncAt ?? null,
    totalCount: mergedItems.length,
    sources: nextSources,
    items: mergedItems,
  };

  await writeNewsCacheAtomic(nextCache, cachePath);
  return nextCache;
}

const isCli =
  process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isCli) {
  const result = await syncNews();
  console.log(
    JSON.stringify(
      {
        lastSyncAt: result.lastSyncAt,
        totalCount: result.totalCount,
        sources: Object.fromEntries(
          Object.entries(result.sources).map(([key, meta]) => [
            key,
            { available: meta.available, itemCount: meta.itemCount, statusMessage: meta.statusMessage },
          ]),
        ),
      },
      null,
      2,
    ),
  );
}
