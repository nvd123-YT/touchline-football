import { useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search, X } from 'lucide-react';
import type { NewsArticle, NewsResponse } from '../types';
import { useApi } from '../lib/api';
import { cls, relativeTime } from '../lib/format';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  SourceBadge,
} from '../components/ui';

function NewsImage({
  article,
  className,
  eager = false,
}: {
  article: NewsArticle;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!article.image || failed) {
    return (
      <span className={cls('news-image-fallback', className)} aria-hidden="true">
        <span>{article.source}</span>
      </span>
    );
  }
  return (
    <span className={cls('news-image', className)}>
      <img
        src={article.image}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export function NewsPage() {
  const state = useApi<NewsResponse>('/news');
  const [source, setSource] = useState('all');
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(15);

  const data = state.data;
  const articles = data?.articles ?? [];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return articles.filter((article) => {
      if (source !== 'all' && article.sourceKey !== source) return false;
      if (!needle) return true;
      return `${article.title} ${article.description} ${article.source}`.toLowerCase().includes(needle);
    });
  }, [articles, source, query]);

  const filtersActive = source !== 'all' || query.trim() !== '';
  const featured = !filtersActive ? filtered[0] || null : null;
  const list = featured ? filtered.slice(1) : filtered;
  const shown = list.slice(0, visible);

  const resetFilters = () => {
    setSource('all');
    setQuery('');
    setVisible(15);
  };

  return (
    <div className="page news-page">
      <header className="page-head">
        <div>
          <p className="kicker">Football wire</p>
          <h1 className="page-title">News from around the game.</h1>
          <p className="lede">
            Transfer talk, match reports, analysis and talking points from BBC Sport, The Guardian,
            Sky Sports and ESPN in one feed.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={state.reload}
          disabled={state.loading}
        >
          <RefreshCw size={15} className={cls(state.loading && 'spin')} aria-hidden="true" />
          Refresh
        </button>
      </header>

      {state.loading && !data ? (
        <LoadingState label="Collecting the latest football stories…" />
      ) : state.error && !data ? (
        <ErrorState message={state.error.message} onRetry={state.reload} />
      ) : data ? (
        <>
          <div className="news-toolbar">
            <div className="filter-pills news-source-pills" role="group" aria-label="Filter news by source">
              <button
                type="button"
                className={cls('filter-pill', source === 'all' && 'active')}
                aria-pressed={source === 'all'}
                onClick={() => {
                  setSource('all');
                  setVisible(15);
                }}
              >
                All stories <span>{articles.length}</span>
              </button>
              {data.sources
                .filter((item) => item.count > 0)
                .map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={cls('filter-pill', source === item.key && 'active')}
                    aria-pressed={source === item.key}
                    onClick={() => {
                      setSource(item.key);
                      setVisible(15);
                    }}
                  >
                    {item.name} <span>{item.count}</span>
                  </button>
                ))}
            </div>
            <label className="input-wrap news-search">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Search news</span>
              <input
                type="search"
                className="text-input"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisible(15);
                }}
                placeholder="Search headlines"
              />
              {query && (
                <button
                  type="button"
                  className="input-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear news search"
                >
                  <X size={15} />
                </button>
              )}
            </label>
          </div>

          <p className="news-updated">
            {filtered.length} {filtered.length === 1 ? 'story' : 'stories'} · Updated{' '}
            {relativeTime(data.updatedAt)}
            {data.usingFallback && ' · showing a saved feed'}
          </p>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Search size={22} />}
              title="No stories match that search"
              text="Try a different phrase or clear the source filter."
            >
              <button type="button" className="btn btn-primary" onClick={resetFilters}>
                Clear filters
              </button>
            </EmptyState>
          ) : (
            <>
              {featured && (
                <article className="news-featured">
                  <a
                    href={featured.link}
                    target="_blank"
                    rel="noreferrer"
                    className="news-featured-link"
                  >
                    <NewsImage article={featured} className="news-featured-image" eager />
                    <div className="news-featured-body">
                      <div className="news-card-meta">
                        <SourceBadge article={featured} />
                        <span>{relativeTime(featured.published)}</span>
                      </div>
                      <h2>{featured.title}</h2>
                      {featured.description && <p>{featured.description}</p>}
                      <span className="news-read-link">
                        Read the full story
                        <ExternalLink size={15} aria-hidden="true" />
                      </span>
                    </div>
                  </a>
                </article>
              )}

              <div className="news-grid">
                {shown.map((article) => (
                  <article className="news-card" key={article.id}>
                    <a href={article.link} target="_blank" rel="noreferrer" className="news-card-link">
                      <NewsImage article={article} className="news-card-image" />
                      <div className="news-card-body">
                        <div className="news-card-meta">
                          <SourceBadge article={article} />
                          <span>{relativeTime(article.published)}</span>
                        </div>
                        <h3>{article.title}</h3>
                        {article.description && <p>{article.description}</p>}
                        <span className="news-card-foot">
                          {article.author ? article.author : 'Read story'}
                          <ExternalLink size={14} aria-hidden="true" />
                        </span>
                      </div>
                    </a>
                  </article>
                ))}
              </div>

              {shown.length < list.length && (
                <div className="news-more">
                  <button type="button" className="btn btn-primary" onClick={() => setVisible((value) => value + 12)}>
                    Show more stories
                  </button>
                  <span>
                    Showing {shown.length + (featured ? 1 : 0)} of {filtered.length}
                  </span>
                </div>
              )}
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
