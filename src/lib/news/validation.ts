import type { JudicialNews, NewsCache, NewsCategory, NewsSourceId, SourceMeta } from './types.ts';

const VALID_SOURCES: readonly NewsSourceId[] = ['TRF3', 'STJ', 'STF'];
const VALID_CATEGORIES: readonly NewsCategory[] = [
  'Direito Previdenciário',
  'Direito Civil',
  'Direito Trabalhista',
  'Direito do Consumidor',
  'Direito Imobiliário',
  'Direito de Família e Sucessões',
  'Direito Constitucional',
  'Outros assuntos',
];

export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_DOMAINS: Record<NewsSourceId, readonly string[]> = {
  TRF3: ['web.trf3.jus.br', 'www.trf3.jus.br', 'trf3.jus.br'],
  STJ: ['www.stj.jus.br', 'res.stj.jus.br', 'stj.jus.br'],
  STF: [
    'noticias.stf.jus.br',
    'portal.stf.jus.br',
    'www.stf.jus.br',
    'stf.jus.br',
  ],
};

export const SOURCE_INFO: Record<
  NewsSourceId,
  { name: string; portalUrl: string; feedUrl: string }
> = {
  TRF3: {
    name: 'Tribunal Regional Federal da 3ª Região',
    portalUrl: 'https://web.trf3.jus.br/noticias/',
    feedUrl:
      'https://web.trf3.jus.br/noticias/GerarRss/ExibirUltimasNoticias?tipo=Noticia',
  },
  STJ: {
    name: 'Superior Tribunal de Justiça',
    portalUrl: 'https://www.stj.jus.br/sites/portalp/Comunicacao/Noticias',
    feedUrl: 'https://res.stj.jus.br/hrestp-c-portalp/RSS.xml',
  },
  STF: {
    name: 'Supremo Tribunal Federal',
    portalUrl: 'https://noticias.stf.jus.br/',
    feedUrl: 'https://noticias.stf.jus.br/feed/',
  },
};

export function isAllowedDomain(hostname: string, source: NewsSourceId): boolean {
  const normalized = hostname.toLowerCase();
  return ALLOWED_DOMAINS[source].includes(normalized);
}

export function validateOfficialUrl(
  rawUrl: string | undefined | null,
  source: NewsSourceId,
  baseUrl?: string,
): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) return null;

  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (!isAllowedDomain(parsed.hostname, source)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function assertSafeXml(xmlText: string): void {
  if (typeof xmlText !== 'string' || !xmlText.trim()) {
    throw new Error('Resposta XML vazia.');
  }
  if (new TextEncoder().encode(xmlText).length > MAX_RESPONSE_BYTES) {
    throw new Error('Resposta XML excede o tamanho máximo permitido.');
  }
  const outsideCdata = xmlText.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(outsideCdata)) {
    throw new Error('Declaração XML potencialmente insegura rejeitada.');
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  aacute: 'á',
  Aacute: 'Á',
  agrave: 'à',
  Agrave: 'À',
  acirc: 'â',
  Acirc: 'Â',
  atilde: 'ã',
  Atilde: 'Ã',
  eacute: 'é',
  Eacute: 'É',
  ecirc: 'ê',
  Ecirc: 'Ê',
  iacute: 'í',
  Iacute: 'Í',
  oacute: 'ó',
  Oacute: 'Ó',
  ocirc: 'ô',
  Ocirc: 'Ô',
  otilde: 'õ',
  Otilde: 'Õ',
  uacute: 'ú',
  Uacute: 'Ú',
  ccedil: 'ç',
  Ccedil: 'Ç',
  ordf: 'ª',
  ordm: 'º',
  ndash: '–',
  mdash: '—',
  laquo: '«',
  raquo: '»',
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_ENTITIES[name] ?? full);
}

export function sanitizePlainText(
  raw: string | undefined | null,
  maxLength?: number,
): string {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw
    .replace(/<(script|style|iframe|object|embed|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  text = decodeHtmlEntities(text)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (maxLength && text.length > maxLength) {
    const sliced = text.slice(0, maxLength - 1);
    const lastSpace = sliced.lastIndexOf(' ');
    text = (lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trimEnd() + '…';
  }
  return text;
}

export function validateRemoteNewsPayload(payload: unknown): NewsCache | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as Record<string, unknown>;
  if (raw.schemaVersion !== undefined && raw.schemaVersion !== 1) return null;
  if (!Array.isArray(raw.items)) return null;

  const validItems: JudicialNews[] = [];
  for (const entry of raw.items) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const source = item.source as NewsSourceId;
    if (!VALID_SOURCES.includes(source)) continue;

    const originalUrl = validateOfficialUrl(
      typeof item.originalUrl === 'string' ? item.originalUrl : null,
      source,
    );
    const title = sanitizePlainText(
      typeof item.title === 'string' ? item.title : '',
      220,
    );
    const publishedAt =
      typeof item.publishedAt === 'string' &&
      Number.isFinite(Date.parse(item.publishedAt))
        ? new Date(Date.parse(item.publishedAt)).toISOString()
        : null;
    if (!originalUrl || !title || !publishedAt) continue;

    const description =
      typeof item.description === 'string'
        ? sanitizePlainText(item.description, 260) || undefined
        : undefined;
    const updatedAt =
      typeof item.updatedAt === 'string' &&
      Number.isFinite(Date.parse(item.updatedAt))
        ? new Date(Date.parse(item.updatedAt)).toISOString()
        : undefined;
    const rawCats = Array.isArray(item.categories)
      ? item.categories.filter((c): c is NewsCategory =>
          VALID_CATEGORIES.includes(c as NewsCategory),
        )
      : [];
    const primaryCat = VALID_CATEGORIES.includes(item.category as NewsCategory)
      ? (item.category as NewsCategory)
      : rawCats[0] ?? 'Outros assuntos';
    const categories = rawCats.length > 0 ? rawCats : [primaryCat];
    const tags = Array.isArray(item.tags)
      ? item.tags
          .filter((t): t is string => typeof t === 'string')
          .map((t) => sanitizePlainText(t, 48))
          .filter(Boolean)
          .slice(0, 6)
      : [];

    validItems.push({
      id:
        sanitizePlainText(typeof item.id === 'string' ? item.id : originalUrl, 240) ||
        originalUrl,
      source,
      title,
      ...(description ? { description } : {}),
      originalUrl,
      publishedAt,
      ...(updatedAt ? { updatedAt } : {}),
      category: primaryCat,
      categories,
      tags,
    });
  }

  if (raw.items.length > 0 && validItems.length === 0) return null;

  const rawSources =
    raw.sources && typeof raw.sources === 'object'
      ? (raw.sources as Record<string, unknown>)
      : {};
  const sources = {} as Record<NewsSourceId, SourceMeta>;
  for (const key of VALID_SOURCES) {
    const info = SOURCE_INFO[key];
    const candidate =
      rawSources[key] && typeof rawSources[key] === 'object'
        ? (rawSources[key] as Record<string, unknown>)
        : {};
    const count = validItems.filter((i) => i.source === key).length;
    sources[key] = {
      source: key,
      name: info.name,
      portalUrl: info.portalUrl,
      feedUrl: info.feedUrl,
      available:
        typeof candidate.available === 'boolean'
          ? candidate.available
          : count > 0,
      lastSuccessAt:
        typeof candidate.lastSuccessAt === 'string' &&
        Number.isFinite(Date.parse(candidate.lastSuccessAt))
          ? candidate.lastSuccessAt
          : null,
      lastAttemptAt:
        typeof candidate.lastAttemptAt === 'string' &&
        Number.isFinite(Date.parse(candidate.lastAttemptAt))
          ? candidate.lastAttemptAt
          : null,
      itemCount: count,
    };
  }

  const lastSuccessfulSyncAt =
    typeof raw.lastSuccessfulSyncAt === 'string' &&
    Number.isFinite(Date.parse(raw.lastSuccessfulSyncAt))
      ? raw.lastSuccessfulSyncAt
      : null;
  const lastSyncAt =
    typeof raw.lastSyncAt === 'string' &&
    Number.isFinite(Date.parse(raw.lastSyncAt))
      ? raw.lastSyncAt
      : lastSuccessfulSyncAt;

  return {
    schemaVersion: 1,
    lastSyncAt,
    lastSuccessfulSyncAt,
    totalCount: validItems.length,
    sources,
    items: validItems,
  };
}
