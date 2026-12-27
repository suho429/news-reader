import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Article,
  CATEGORIES,
  MAX_DEVELOPER_RESULTS,
  NewsApiError,
  type NewsCategory,
  type NewsLanguage,
  type NewsPageResponse,
  PAGE_SIZE,
  fetchNewsPage,
  loadFavorites,
  saveFavorites,
} from './lib/newsapi';
import { HeadlinesList } from './components/HeadlinesList';

type ViewMode = 'live' | 'favorites';

function makeFilterKey(category: NewsCategory, query: string, lang: NewsLanguage): string {
  const trimmed = query.trim().toLowerCase();
  return `${lang}|${trimmed ? `q:${trimmed}` : `cat:${category}`}`;
}

export default function App() {
  const [category, setCategory] = useState<NewsCategory>('technology');
  const [lang, setLang] = useState<NewsLanguage>('ko');
  const [resolvedLang, setResolvedLang] = useState<NewsLanguage>('ko');
  const [fallbackFrom, setFallbackFrom] = useState<NewsLanguage | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('live');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Live feed state
  const [page, setPage] = useState(1);
  const [articleIndex, setArticleIndex] = useState(0);
  const [articles, setArticles] = useState<Article[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Favorites state (kept separate so live navigation is never disrupted)
  const [favorites, setFavorites] = useState<Article[]>(() => loadFavorites());
  const [favPage, setFavPage] = useState(1);
  const [favIndex, setFavIndex] = useState(0);

  // Per-filter-key page cache + in-flight request deduplication
  const cacheRef = useRef<Map<string, Map<number, NewsPageResponse>>>(new Map());
  const inFlightRef = useRef<Map<string, Promise<NewsPageResponse>>>(new Map());
  const activeKeyRef = useRef<string>(makeFilterKey('technology', '', 'ko'));

  const filterKey = useMemo(
    () => makeFilterKey(category, activeQuery, lang),
    [category, activeQuery, lang]
  );
  activeKeyRef.current = filterKey;

  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);

  const favoriteUrls = useMemo(() => new Set(favorites.map((item) => item.url)), [favorites]);
  const isFavorite = useCallback((url: string) => favoriteUrls.has(url), [favoriteUrls]);

  const getCachedPage = useCallback((key: string, pageNum: number): NewsPageResponse | undefined => {
    return cacheRef.current.get(key)?.get(pageNum);
  }, []);

  const setCachedPage = useCallback((key: string, pageNum: number, data: NewsPageResponse) => {
    let pageMap = cacheRef.current.get(key);
    if (!pageMap) {
      pageMap = new Map();
      cacheRef.current.set(key, pageMap);
    }
    pageMap.set(pageNum, data);
  }, []);

  const fetchWithCache = useCallback(
    async (
      cat: NewsCategory,
      query: string,
      pageNum: number,
      targetLang: NewsLanguage
    ): Promise<NewsPageResponse> => {
      const key = makeFilterKey(cat, query, targetLang);
      const cached = getCachedPage(key, pageNum);
      if (cached) return cached;

      const reqKey = `${key}#${pageNum}`;
      const existing = inFlightRef.current.get(reqKey);
      if (existing) return existing;

      const promise = fetchNewsPage({ category: cat, query, page: pageNum, lang: targetLang })
        .then((data) => {
          setCachedPage(key, pageNum, data);
          return data;
        })
        .finally(() => {
          inFlightRef.current.delete(reqKey);
        });

      inFlightRef.current.set(reqKey, promise);
      return promise;
    },
    [getCachedPage, setCachedPage]
  );

  const loadLivePage = useCallback(
    async (
      targetPage: number,
      targetIndex: number,
      options?: {
        cat?: NewsCategory;
        query?: string;
        lang?: NewsLanguage;
        clearBeforeLoad?: boolean;
        forceRefresh?: boolean;
      }
    ) => {
      const targetCat = options?.cat ?? category;
      const targetQuery = options?.query ?? activeQuery;
      const targetLang = options?.lang ?? lang;
      const key = makeFilterKey(targetCat, targetQuery, targetLang);

      if (options?.forceRefresh) {
        cacheRef.current.get(key)?.delete(targetPage);
      }

      const cached = getCachedPage(key, targetPage);
      if (cached) {
        setError(null);
        setIsLoading(false);
        setPage(targetPage);
        setArticles(cached.articles);
        setTotalResults(cached.totalResults);
        setResolvedLang(cached.language);
        setFallbackFrom(cached.fallbackFrom);
        setArticleIndex(cached.articles.length > 0 ? Math.min(targetIndex, cached.articles.length - 1) : 0);
        return;
      }

      if (options?.clearBeforeLoad) {
        setArticles([]);
      }
      setError(null);
      setIsLoading(true);
      setPage(targetPage);
      setArticleIndex(targetIndex);

      try {
        const data = await fetchWithCache(targetCat, targetQuery, targetPage, targetLang);
        if (activeKeyRef.current !== key) return;
        setArticles(data.articles);
        setTotalResults(data.totalResults);
        setResolvedLang(data.language);
        setFallbackFrom(data.fallbackFrom);
        setArticleIndex(data.articles.length > 0 ? Math.min(targetIndex, data.articles.length - 1) : 0);
        setError(null);
      } catch (err) {
        if (activeKeyRef.current !== key) return;
        const message =
          err instanceof NewsApiError
            ? err.message
            : 'An unexpected error occurred while loading news.';
        setError(message);
        setArticles([]);
      } finally {
        if (activeKeyRef.current === key) {
          setIsLoading(false);
        }
      }
    },
    [activeQuery, category, fetchWithCache, getCachedPage, lang]
  );

  // Initial load on mount (Korean-first)
  useEffect(() => {
    void loadLivePage(1, 0, { cat: 'technology', query: '', lang: 'ko', clearBeforeLoad: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Prefetch adjacent pages in live mode
  useEffect(() => {
    if (viewMode !== 'live' || isLoading || error || articles.length === 0) return;

    const cappedTotal = Math.min(totalResults, MAX_DEVELOPER_RESULTS);
    const hasNextPage = page * PAGE_SIZE < cappedTotal && articles.length >= PAGE_SIZE;

    if (articleIndex === 1 && hasNextPage && !getCachedPage(filterKey, page + 1)) {
      void fetchWithCache(category, activeQuery, page + 1, lang).catch(() => {
        // Silent prefetch failure; errors surface only on explicit navigation.
      });
    }

    if (articleIndex === 0 && page > 1 && !getCachedPage(filterKey, page - 1)) {
      void fetchWithCache(category, activeQuery, page - 1, lang).catch(() => {
        // Silent prefetch failure.
      });
    }
  }, [
    activeQuery,
    articleIndex,
    articles.length,
    category,
    error,
    fetchWithCache,
    filterKey,
    getCachedPage,
    isLoading,
    lang,
    page,
    totalResults,
    viewMode,
  ]);

  // Filter actions
  const handleSelectLang = (nextLang: NewsLanguage) => {
    if (nextLang === lang && viewMode === 'live') return;
    setViewMode('live');
    setMobileFiltersOpen(false);
    setLang(nextLang);
    setResolvedLang(nextLang);
    setFallbackFrom(null);
    setArticles([]);
    setTotalResults(0);
    setError(null);
    setIsLoading(true);
    void loadLivePage(1, 0, { cat: category, query: activeQuery, lang: nextLang, clearBeforeLoad: true });
  };

  const handleSelectCategory = (nextCategory: NewsCategory) => {
    setViewMode('live');
    setMobileFiltersOpen(false);
    setSearchInput('');
    setActiveQuery('');
    setCategory(nextCategory);
    setFallbackFrom(null);
    setArticles([]);
    setTotalResults(0);
    setError(null);
    setIsLoading(true);
    void loadLivePage(1, 0, { cat: nextCategory, query: '', lang, clearBeforeLoad: true });
  };

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    setViewMode('live');
    setMobileFiltersOpen(false);
    setActiveQuery(trimmed);
    setFallbackFrom(null);
    setArticles([]);
    setTotalResults(0);
    setError(null);
    setIsLoading(true);
    void loadLivePage(1, 0, { cat: category, query: trimmed, lang, clearBeforeLoad: true });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    if (activeQuery) {
      setViewMode('live');
      setActiveQuery('');
      setFallbackFrom(null);
      setArticles([]);
      setTotalResults(0);
      setError(null);
      setIsLoading(true);
      void loadLivePage(1, 0, { cat: category, query: '', lang, clearBeforeLoad: true });
    }
  };

  const handleToggleFavorite = (article: Article) => {
    setFavorites((prev) => {
      const exists = prev.some((item) => item.url === article.url);
      if (exists) {
        const next = prev.filter((item) => item.url !== article.url);
        // Clamp favorites page/index without touching live navigation state
        const maxPage = Math.max(1, Math.ceil(next.length / PAGE_SIZE));
        if (favPage > maxPage) {
          setFavPage(maxPage);
          setFavIndex(Math.max(0, next.length - (maxPage - 1) * PAGE_SIZE - 1));
        } else {
          const itemsOnPage = next.slice((favPage - 1) * PAGE_SIZE, favPage * PAGE_SIZE);
          if (favIndex >= itemsOnPage.length) {
            setFavIndex(Math.max(0, itemsOnPage.length - 1));
          }
        }
        return next;
      }
      return [article, ...prev];
    });
  };

  const handleToggleFavoritesView = () => {
    setViewMode((prev) => (prev === 'favorites' ? 'live' : 'favorites'));
    setMobileFiltersOpen(false);
  };

  // Favorites pagination slice
  const favPageArticles = useMemo(() => {
    const start = (favPage - 1) * PAGE_SIZE;
    return favorites.slice(start, start + PAGE_SIZE);
  }, [favorites, favPage]);

  // Unified navigation handlers
  const handleJumpToArticle = useCallback(
    (absIndex: number) => {
      const targetPage = Math.floor(absIndex / PAGE_SIZE) + 1;
      const targetIndex = absIndex % PAGE_SIZE;

      if (viewMode === 'favorites') {
        setFavPage(targetPage);
        setFavIndex(targetIndex);
        return;
      }

      if (targetPage === page) {
        setArticleIndex(targetIndex);
      } else {
        void loadLivePage(targetPage, targetIndex);
      }
    },
    [loadLivePage, page, viewMode]
  );

  const handleFirstPage = useCallback(() => {
    if (viewMode === 'favorites') {
      setFavPage(1);
      setFavIndex(0);
      return;
    }
    if (page === 1) {
      setArticleIndex(0);
    } else {
      void loadLivePage(1, 0);
    }
  }, [loadLivePage, page, viewMode]);

  const handlePrev = useCallback(() => {
    if (viewMode === 'favorites') {
      if (favIndex > 0) {
        setFavIndex(favIndex - 1);
      } else if (favPage > 1) {
        setFavPage(favPage - 1);
        setFavIndex(PAGE_SIZE - 1);
      }
      return;
    }

    if (articleIndex > 0) {
      setArticleIndex(articleIndex - 1);
    } else if (page > 1) {
      void loadLivePage(page - 1, PAGE_SIZE - 1);
    }
  }, [articleIndex, favIndex, favPage, loadLivePage, page, viewMode]);

  const handleNext = useCallback(() => {
    if (viewMode === 'favorites') {
      if (favIndex < favPageArticles.length - 1) {
        setFavIndex(favIndex + 1);
      } else if (favPage * PAGE_SIZE < favorites.length) {
        setFavPage(favPage + 1);
        setFavIndex(0);
      }
      return;
    }

    if (articleIndex < articles.length - 1) {
      setArticleIndex(articleIndex + 1);
    } else {
      const cappedTotal = Math.min(totalResults, MAX_DEVELOPER_RESULTS);
      if (page * PAGE_SIZE < cappedTotal && articles.length >= PAGE_SIZE) {
        void loadLivePage(page + 1, 0);
      }
    }
  }, [
    articleIndex,
    articles.length,
    favIndex,
    favPage,
    favPageArticles.length,
    favorites.length,
    loadLivePage,
    page,
    totalResults,
    viewMode,
  ]);

  // Keyboard navigation (Left / Right arrows)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handlePrev();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev]);

  const isFavoritesView = viewMode === 'favorites';
  const activeFeedLabel = isFavoritesView
    ? `Favorites (${favorites.length})`
    : activeQuery
      ? `Search: “${activeQuery}”`
      : CATEGORIES.find((c) => c.id === category)?.label ?? 'Technology';

  return (
    <div className="app-shell">
      <header className="mobile-header">
        <div className="brand-inline">
          <span className="brand-mark" aria-hidden="true">N</span>
          <span className="brand-name">News Reader</span>
        </div>
        <button
          type="button"
          className="filter-toggle-btn"
          aria-expanded={mobileFiltersOpen}
          aria-controls="sidebar-filters"
          onClick={() => setMobileFiltersOpen((open) => !open)}
        >
          {mobileFiltersOpen ? 'Hide Filters' : 'Show Filters'}
        </button>
      </header>

      <aside
        id="sidebar-filters"
        className={`sidebar ${mobileFiltersOpen ? 'is-open' : ''}`}
        aria-label="News filters and navigation"
      >
        <div className="sidebar-header">
          <span className="brand-mark" aria-hidden="true">N</span>
          <div>
            <h1 className="brand-title">News Reader</h1>
            <p className="brand-subtitle">Powered by NewsAPI.org</p>
          </div>
        </div>

        <div className="lang-switcher" role="group" aria-label="Article language">
          <button
            type="button"
            className={`lang-btn ${lang === 'ko' ? 'is-active' : ''}`}
            aria-pressed={lang === 'ko'}
            onClick={() => handleSelectLang('ko')}
          >
            한국어
          </button>
          <button
            type="button"
            className={`lang-btn ${lang === 'en' ? 'is-active' : ''}`}
            aria-pressed={lang === 'en'}
            onClick={() => handleSelectLang('en')}
          >
            English
          </button>
        </div>

        <form className="search-form" role="search" onSubmit={handleSearchSubmit}>
          <label htmlFor="news-search" className="visually-hidden">
            Search articles
          </label>
          <div className="search-input-wrap">
            <input
              id="news-search"
              type="search"
              placeholder="Search headlines…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            {searchInput && (
              <button
                type="button"
                className="search-clear"
                aria-label="Clear search"
                onClick={handleClearSearch}
              >
                ×
              </button>
            )}
          </div>
          <button type="submit" className="search-submit">
            Search
          </button>
        </form>

        <nav className="category-nav" aria-label="Categories">
          <h2 className="sidebar-section-title">Categories</h2>
          <ul className="category-list">
            {CATEGORIES.map((item) => {
              const isActive = !isFavoritesView && !activeQuery && category === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`category-btn ${isActive ? 'is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => handleSelectCategory(item.id)}
                  >
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`favorites-toggle-btn ${isFavoritesView ? 'is-active' : ''}`}
            aria-pressed={isFavoritesView}
            onClick={handleToggleFavoritesView}
          >
            <span>{isFavoritesView ? '← Back to Live Feed' : '★ Favorites'}</span>
            <span className="count-badge">{favorites.length}</span>
          </button>
        </div>
      </aside>

      <main className="content-area">
        <div className="content-header">
          <h2 className="feed-heading">{activeFeedLabel}</h2>
          <p className="feed-meta">
            {isFavoritesView
              ? `${favorites.length} saved article${favorites.length === 1 ? '' : 's'}`
              : fallbackFrom === 'ko'
                ? 'No Korean results · Showing English articles'
                : resolvedLang === 'ko'
                  ? activeQuery
                    ? '한국어 검색 · 최신순'
                    : '한국어 뉴스 · 최신순'
                  : activeQuery
                    ? 'English Search · Newest'
                    : 'Top US Headlines'}
          </p>
        </div>

        <HeadlinesList
          articles={isFavoritesView ? favPageArticles : articles}
          articleIndex={isFavoritesView ? favIndex : articleIndex}
          page={isFavoritesView ? favPage : page}
          pageSize={PAGE_SIZE}
          totalResults={isFavoritesView ? favorites.length : totalResults}
          maxResults={isFavoritesView ? Math.max(favorites.length, PAGE_SIZE) : MAX_DEVELOPER_RESULTS}
          displayLang={isFavoritesView ? lang : resolvedLang}
          isLoading={isFavoritesView ? false : isLoading}
          error={isFavoritesView ? null : error}
          isFavoritesView={isFavoritesView}
          isFavorite={isFavorite}
          onToggleFavorite={handleToggleFavorite}
          onJumpToArticle={handleJumpToArticle}
          onFirstPage={handleFirstPage}
          onPrev={handlePrev}
          onNext={handleNext}
          onRetry={() => void loadLivePage(page, articleIndex, { forceRefresh: true })}
        />
      </main>
    </div>
  );
}
