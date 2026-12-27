export const PAGE_SIZE = 3;
export const MAX_DEVELOPER_RESULTS = 100;
const FAVORITES_STORAGE_KEY = 'news-reader:favorites:v1';

export type NewsLanguage = 'ko' | 'en';

export type NewsCategory =
  | 'technology'
  | 'general'
  | 'science'
  | 'sports'
  | 'business'
  | 'health'
  | 'entertainment';

export interface CategoryOption {
  id: NewsCategory;
  label: string;
}

export const CATEGORIES: readonly CategoryOption[] = [
  { id: 'technology', label: 'Technology' },
  { id: 'general', label: 'General' },
  { id: 'science', label: 'Science' },
  { id: 'sports', label: 'Sports' },
  { id: 'business', label: 'Business' },
  { id: 'health', label: 'Health' },
  { id: 'entertainment', label: 'Entertainment' },
] as const;

export interface ArticleSource {
  id: string | null;
  name: string;
}

export interface Article {
  source: ArticleSource;
  author: string | null;
  title: string;
  description: string | null;
  url: string;
  urlToImage: string | null;
  publishedAt: string | null;
  content: string | null;
}

export interface NewsPageResponse {
  status: 'ok';
  mode: 'search' | 'category';
  language: NewsLanguage;
  fallbackFrom: NewsLanguage | null;
  page: number;
  pageSize: number;
  totalResults: number;
  articles: Article[];
}

export class NewsApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'error') {
    super(message);
    this.name = 'NewsApiError';
    this.status = status;
    this.code = code;
  }
}

export interface FetchNewsParams {
  category: NewsCategory;
  query: string;
  page: number;
  lang: NewsLanguage;
  signal?: AbortSignal;
}

export function buildProxyUrl({ category, query, page, lang }: Omit<FetchNewsParams, 'signal'>): string {
  const params = new URLSearchParams();
  params.set('lang', lang);
  params.set('pageSize', String(PAGE_SIZE));
  params.set('page', String(page));

  const trimmed = query.trim();
  if (trimmed.length > 0) {
    params.set('q', trimmed);
  } else {
    params.set('category', category);
  }

  return `/api/news?${params.toString()}`;
}

function getFriendlyErrorMessage(status: number, serverMessage?: string): string {
  if (status === 429) {
    return 'Daily request limit reached. NewsAPI Developer plan allows up to 100 requests per day.';
  }
  if (status === 401 || status === 403) {
    return 'NewsAPI authentication failed. Check that NEWSAPI_KEY is set correctly in your .env file.';
  }
  if (status === 426) {
    return 'Maximum results limit reached. NewsAPI Developer plan caps accessible results at 100 articles.';
  }
  if (status === 400) {
    return serverMessage || 'Invalid request parameters.';
  }
  return serverMessage || `Unable to load articles (HTTP ${status}).`;
}

export async function fetchNewsPage({
  category,
  query,
  page,
  lang,
  signal,
}: FetchNewsParams): Promise<NewsPageResponse> {
  const url = buildProxyUrl({ category, query, page, lang });
  // Safe client-side debug log: proxied URL contains no API key.
  console.info('[NewsReader] GET', url);

  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new NewsApiError('Network error while contacting the News Reader proxy server.', 0, 'networkError');
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || payload?.status === 'error') {
    const message = getFriendlyErrorMessage(
      response.status,
      typeof payload?.message === 'string' ? payload.message : undefined
    );
    const code = typeof payload?.code === 'string' ? payload.code : 'upstreamError';
    throw new NewsApiError(message, response.status, code);
  }

  const articles: Article[] = Array.isArray(payload.articles)
    ? payload.articles.filter(
        (item: Article | null | undefined): item is Article =>
          Boolean(item && typeof item.url === 'string' && item.url.trim() !== '' && item.title !== '[Removed]')
      )
    : [];

  return {
    status: 'ok',
    mode: query.trim().length > 0 ? 'search' : 'category',
    language: payload.language === 'en' ? 'en' : 'ko',
    fallbackFrom: payload.fallbackFrom === 'ko' ? 'ko' : null,
    page: typeof payload.page === 'number' ? payload.page : page,
    pageSize: typeof payload.pageSize === 'number' ? payload.pageSize : PAGE_SIZE,
    totalResults: typeof payload.totalResults === 'number' ? payload.totalResults : articles.length,
    articles,
  };
}

export function loadFavorites(): Article[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Article => Boolean(item && typeof item.url === 'string' && item.title)
    );
  } catch {
    return [];
  }
}

export function saveFavorites(favorites: Article[]): void {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}
