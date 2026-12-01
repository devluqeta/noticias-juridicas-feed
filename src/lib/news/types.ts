export type NewsSourceId = 'TRF3' | 'STJ' | 'STF';

export type NewsCategory =
  | 'Direito Previdenciário'
  | 'Direito Civil'
  | 'Direito Trabalhista'
  | 'Direito do Consumidor'
  | 'Direito Imobiliário'
  | 'Direito de Família e Sucessões'
  | 'Direito Constitucional'
  | 'Outros assuntos';

export interface JudicialNews {
  id: string;
  source: NewsSourceId;
  title: string;
  description?: string;
  originalUrl: string;
  publishedAt: string;
  updatedAt?: string;
  category?: NewsCategory;
  categories?: NewsCategory[];
  tags: string[];
}

export interface SourceMeta {
  source: NewsSourceId;
  name: string;
  portalUrl: string;
  feedUrl: string;
  available: boolean;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  itemCount: number;
  etag?: string | null;
  lastModified?: string | null;
  statusMessage?: string;
}

export interface NewsCache {
  schemaVersion?: number;
  lastSyncAt: string | null;
  lastSuccessfulSyncAt: string | null;
  totalCount: number;
  sources: Record<NewsSourceId, SourceMeta>;
  items: JudicialNews[];
}
