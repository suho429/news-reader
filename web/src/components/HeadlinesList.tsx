import { useEffect, useState } from 'react';
import type { Article, NewsLanguage } from '../lib/newsapi';

interface HeadlinesListProps {
  articles: Article[];
  articleIndex: number;
  page: number;
  pageSize: number;
  totalResults: number;
  maxResults: number;
  displayLang: NewsLanguage;
  isLoading: boolean;
  error: string | null;
  isFavoritesView: boolean;
  isFavorite: (url: string) => boolean;
  onToggleFavorite: (article: Article) => void;
  onJumpToArticle: (absIndex: number) => void;
  onFirstPage: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRetry: () => void;
}

const FALLBACK_IMAGE = '/placeholder.png';

function formatPublishedDate(iso: string | null, lang: NewsLanguage): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function HeadlinesList({
  articles,
  articleIndex,
  page,
  pageSize,
  totalResults,
  maxResults,
  displayLang,
  isLoading,
  error,
  isFavoritesView,
  isFavorite,
  onToggleFavorite,
  onJumpToArticle,
  onFirstPage,
  onPrev,
  onNext,
  onRetry,
}: HeadlinesListProps) {
  const safeIndex = articles.length > 0 ? Math.min(articleIndex, articles.length - 1) : 0;
  const currentArticle = articles[safeIndex] ?? null;

  const [imgSrc, setImgSrc] = useState<string>(FALLBACK_IMAGE);

  useEffect(() => {
    setImgSrc(currentArticle?.urlToImage || FALLBACK_IMAGE);
  }, [currentArticle?.url, currentArticle?.urlToImage]);

  if (isLoading) {
    return (
      <section className="reader-stage" aria-busy="true">
        <div className="loading-skeleton" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p className="loading-label">Loading headlines…</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="reader-stage">
        <div className="state-card" role="alert">
          <h2>Unable to load news</h2>
          <p>{error}</p>
          <button type="button" className="btn-primary" onClick={onRetry}>
            Try Again
          </button>
        </div>
      </section>
    );
  }

  if (!currentArticle) {
    return (
      <section className="reader-stage">
        <div className="state-card" role="status">
          <h2>{isFavoritesView ? 'No saved favorites yet' : 'No articles found'}</h2>
          <p>
            {isFavoritesView
              ? 'Save articles from any feed using “Save to Favorites” to read them here anytime.'
              : 'Try another search keyword or switch to a different category.'}
          </p>
          {page > 1 && (
            <button type="button" className="btn-primary" onClick={onFirstPage}>
              Back to First Page
            </button>
          )}
        </div>
      </section>
    );
  }

  const saved = isFavorite(currentArticle.url);
  const formattedDate = formatPublishedDate(currentArticle.publishedAt, displayLang);
  const cappedTotal = Math.min(totalResults, maxResults);
  const absoluteStart = (page - 1) * pageSize;
  const currentPageEnd = absoluteStart + articles.length;
  const effectiveTotal =
    articles.length < pageSize ? currentPageEnd : Math.max(cappedTotal, currentPageEnd);
  const currentAbsNumber = absoluteStart + safeIndex + 1;
  const showAllPages = effectiveTotal <= 9;
  const pageNumbers = showAllPages
    ? Array.from({ length: effectiveTotal }, (_, idx) => idx + 1)
    : articles.map((_, idx) => absoluteStart + idx + 1);

  const canGoFirst = page > 1 || safeIndex > 0;
  const canGoPrev = page > 1 || safeIndex > 0;
  const hasNextInPage = safeIndex < articles.length - 1;
  const hasNextPage = page * pageSize < effectiveTotal && articles.length >= pageSize;
  const canGoNext = hasNextInPage || hasNextPage;

  return (
    <section className="reader-stage" aria-label={isFavoritesView ? 'Favorite articles' : 'Featured article'}>
      <article className="featured-card">
        <div className="featured-media">
          <img
            src={imgSrc}
            alt={currentArticle.title}
            className="featured-image"
            referrerPolicy="no-referrer"
            onError={() => {
              if (imgSrc !== FALLBACK_IMAGE) {
                setImgSrc(FALLBACK_IMAGE);
              }
            }}
          />
          <div className="featured-scrim" aria-hidden="true" />
        </div>

        <div className="featured-overlay">
          <div className="article-meta">
            <span className="source-badge">{currentArticle.source.name}</span>
            {formattedDate && (
              <time dateTime={currentArticle.publishedAt ?? undefined}>{formattedDate}</time>
            )}
            {currentArticle.author && (
              <span className="article-author">By {currentArticle.author}</span>
            )}
          </div>

          <h2 className="article-title">{currentArticle.title}</h2>

          {currentArticle.description && (
            <p className="article-description">{currentArticle.description}</p>
          )}

          <div className="article-actions">
            <a
              href={currentArticle.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              View Full Article
            </a>

            <button
              type="button"
              className={`btn-secondary ${saved ? 'is-saved' : ''}`}
              aria-pressed={saved}
              onClick={() => onToggleFavorite(currentArticle)}
            >
              {saved ? '★ Saved to Favorites' : '☆ Save to Favorites'}
            </button>
          </div>
        </div>
      </article>

      <nav className="pager" aria-label="Article pagination">
        <button
          type="button"
          className="pager-btn"
          onClick={onFirstPage}
          disabled={!canGoFirst}
          aria-label="First page"
          title="First page"
        >
          «
        </button>

        <button
          type="button"
          className="pager-btn"
          onClick={onPrev}
          disabled={!canGoPrev}
          aria-label="Previous article"
          title="Previous article"
        >
          ‹
        </button>

        <div
          className="pager-dots"
          role="group"
          aria-label={showAllPages ? 'All articles' : 'Articles on current page'}
        >
          {pageNumbers.map((absNumber) => {
            const isActive = absNumber === currentAbsNumber;
            return (
              <button
                key={absNumber}
                type="button"
                className={`pager-btn pager-dot ${isActive ? 'is-active' : ''}`}
                aria-current={isActive ? 'true' : undefined}
                aria-label={`Article ${absNumber}`}
                onClick={() => onJumpToArticle(absNumber - 1)}
              >
                {absNumber}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="pager-btn"
          onClick={onNext}
          disabled={!canGoNext}
          aria-label="Next article"
          title="Next article"
        >
          ›
        </button>
      </nav>
    </section>
  );
}
