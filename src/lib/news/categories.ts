import type { JudicialNews, NewsCategory } from './types.ts';

export const NEWS_CATEGORIES: readonly NewsCategory[] = [
  'Direito Previdenciário',
  'Direito Civil',
  'Direito Trabalhista',
  'Direito do Consumidor',
  'Direito Imobiliário',
  'Direito de Família e Sucessões',
  'Direito Constitucional',
  'Outros assuntos',
];

export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const PREVIDENCIARIO_STRONG_TERMS = [
  'inss',
  'previdencia social',
  'direito previdenciario',
  'aposentadoria',
  'auxilio-doenca',
  'auxilio doenca',
  'auxilio por incapacidade',
  'auxilio-acidente',
  'auxilio acidente',
  'beneficio de prestacao continuada',
  'pensao por morte',
  'salario-maternidade',
  'salario maternidade',
  'segurado especial',
  'beneficio previdenciario',
  'beneficios previdenciarios',
  'revisao de beneficio',
  'revisao de beneficios',
  'revisao da vida toda',
  'reforma da previdencia',
  'contribuicao previdenciaria',
  'contribuicoes previdenciarias',
  'perfil profissiografico previdenciario',
  'ltcat',
  'cnis',
  'pericia medica previdenciaria',
  'regime geral de previdencia social',
  'rgps',
  'fator previdenciario',
  'tempo especial',
  'atividade especial',
];

function isPrevidenciarioContext(haystack: string): boolean {
  if (PREVIDENCIARIO_STRONG_TERMS.some((term) => haystack.includes(term))) {
    return true;
  }
  if (/\b(?:bpc|loas)\b/.test(haystack)) {
    return true;
  }
  if (
    /\bppp\b/.test(haystack) &&
    /(previdenci|inss|aposentad|especial|nociv|laudo|trabalh)/.test(haystack)
  ) {
    return true;
  }
  if (
    haystack.includes('tempo de contribuicao') &&
    /(inss|previdenci|aposentad|segurado|beneficio)/.test(haystack)
  ) {
    return true;
  }
  return false;
}

const OTHER_CATEGORY_RULES: {
  category: NewsCategory;
  match: (haystack: string) => boolean;
}[] = [
  {
    category: 'Direito Civil',
    match: (h) =>
      [
        'direito civil',
        'codigo civil',
        'responsabilidade civil',
        'danos morais',
        'indenizacao',
        'contrato',
        'obrigacoes',
        'prescricao civil',
      ].some((t) => h.includes(t)),
  },
  {
    category: 'Direito Trabalhista',
    match: (h) =>
      [
        'trabalhist',
        'clt',
        'fgts',
        'vinculo de emprego',
        'horas extras',
        'adicional de insalubridade',
        'adicional de periculosidade',
        'rescisao contratual',
        'acidente de trabalho',
        'justa causa',
        'terceirizacao',
        'justica do trabalho',
      ].some((t) => h.includes(t)),
  },
  {
    category: 'Direito do Consumidor',
    match: (h) =>
      [
        'consumidor',
        'codigo de defesa do consumidor',
        'plano de saude',
        'companhia aerea',
        'cobranca indevida',
        'negativacao',
        'cadastro de inadimplentes',
        'vicio do produto',
        'servico bancario',
        'superendividamento',
      ].some((t) => h.includes(t)) || /\bcdc\b/.test(h),
  },
  {
    category: 'Direito Imobiliário',
    match: (h) =>
      [
        'direito imobiliario',
        'usucapiao',
        'matricula do imovel',
        'registro de imoveis',
        'locacao',
        'despejo',
        'condominio',
        'incorporacao imobiliaria',
        'financiamento imobiliario',
        'regularizacao fundiaria',
        'bem imovel',
      ].some((t) => h.includes(t)),
  },
  {
    category: 'Direito de Família e Sucessões',
    match: (h) =>
      [
        'divorcio',
        'pensao alimenticia',
        'guarda compartilhada',
        'guarda de menor',
        'inventario',
        'partilha de bens',
        'heranca',
        'sucessao',
        'testamento',
        'uniao estavel',
        'alienacao parental',
        'direito de familia',
      ].some((t) => h.includes(t)) ||
      (h.includes('alimentos') && /(pensao|filho|guarda|familia)/.test(h)),
  },
  {
    category: 'Direito Constitucional',
    match: (h) =>
      [
        'direito constitucional',
        'inconstitucionalidade',
        'repercussao geral',
        'direitos fundamentais',
        'emenda constitucional',
        'constituicao federal',
      ].some((t) => h.includes(t)) || /\b(?:adpf|adi|ado|adc)\b/.test(h),
  },
];

export function classifyNewsCategories(
  title: string,
  description = '',
  tags: string[] = [],
): NewsCategory[] {
  const haystack = normalizeForSearch([title, description, ...tags].join(' '));
  const matched: NewsCategory[] = [];

  if (isPrevidenciarioContext(haystack)) {
    matched.push('Direito Previdenciário');
  }

  for (const rule of OTHER_CATEGORY_RULES) {
    if (rule.match(haystack)) {
      matched.push(rule.category);
    }
  }

  return matched.length > 0 ? matched : ['Outros assuntos'];
}

export function classifyNewsCategory(
  title: string,
  description = '',
  tags: string[] = [],
): NewsCategory {
  return classifyNewsCategories(title, description, tags)[0];
}

export function isPrevidenciarioNews(item: JudicialNews): boolean {
  if (item.category === 'Direito Previdenciário') return true;
  if (item.categories?.includes('Direito Previdenciário')) return true;
  return false;
}

const TOPIC_MATCHERS: Record<string, (haystack: string) => boolean> = {
  'aposentadoria-rural': (h) =>
    [
      'aposentadoria rural',
      'trabalhador rural',
      'segurado especial',
      'atividade rural',
      'trabalho rural',
      'rural infantil',
    ].some((t) => h.includes(t)),
  'aposentadoria-urbana': (h) =>
    [
      'aposentadoria urbana',
      'aposentadoria por idade',
      'aposentadoria por tempo de contribuicao',
      'tempo de contribuicao',
      'cnis',
    ].some((t) => h.includes(t)),
  'aposentadoria-especial': (h) =>
    [
      'aposentadoria especial',
      'tempo especial',
      'atividade especial',
      'agente nocivo',
      'agentes nocivos',
      'ltcat',
      'exposicao a ruido',
    ].some((t) => h.includes(t)) ||
    (h.includes('aposentadoria') &&
      /(?:como especial|especial em|insalubr|periculos)/.test(h)) ||
    (/\bppp\b/.test(h) && /(aposentad|especial|inss|previdenci)/.test(h)),
  'aposentadoria-por-incapacidade-permanente': (h) =>
    [
      'incapacidade permanente',
      'aposentadoria por invalidez',
      'invalidez permanente',
    ].some((t) => h.includes(t)),
  'auxilio-por-incapacidade-temporaria': (h) =>
    [
      'incapacidade temporaria',
      'auxilio-doenca',
      'auxilio doenca',
      'auxilio-acidente',
      'auxilio acidente',
      'pericia medica',
    ].some((t) => h.includes(t)),
  'bpc-loas': (h) =>
    /\b(?:bpc|loas)\b/.test(h) || h.includes('beneficio de prestacao continuada'),
  'revisao-de-beneficios': (h) =>
    [
      'revisao de beneficio',
      'revisao de beneficios',
      'revisao da vida toda',
      'calculo do beneficio',
      'renda mensal inicial',
    ].some((t) => h.includes(t)) ||
    (h.includes('revisao') && /(inss|aposentad|previdenci|beneficio)/.test(h)),
};

export function matchNewsForPrevidenciarioTopic(
  items: JudicialNews[],
  topicSlug: string,
  limit = 3,
): JudicialNews[] {
  const matcher = TOPIC_MATCHERS[topicSlug];
  if (!matcher) return [];
  return items
    .filter((item) => {
      if (!isPrevidenciarioNews(item)) return false;
      const haystack = normalizeForSearch(
        [item.title, item.description ?? '', ...(item.tags ?? [])].join(' '),
      );
      return matcher(haystack);
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, limit);
}
