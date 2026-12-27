const NEWSAPI_BASE = 'https://newsapi.org/v2';

export const ALLOWED_CATEGORIES = new Set([
  'technology',
  'general',
  'science',
  'sports',
  'business',
  'health',
  'entertainment',
]);

export const KOREAN_CATEGORY_QUERIES = {
  technology: '기술 OR 인공지능 OR AI OR 반도체 OR 소프트웨어',
  general: '한국 OR 사회 OR 정치 OR 뉴스',
  science: '과학 OR 우주 OR 연구 OR 발견',
  sports: '스포츠 OR 축구 OR 야구 OR 농구 OR 올림픽',
  business: '경제 OR 증시 OR 금융 OR 기업 OR 투자',
  health: '건강 OR 의료 OR 병원 OR 질병 OR 의학',
  entertainment: '영화 OR 드라마 OR 음악 OR 연예 OR 공연',
};

function parsePositiveInt(value, fallback, max = Infinity) {
  const num = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(num, max);
}

export function getApiKey() {
  const key = (process.env.NEWSAPI_KEY || '').trim();
  return key.length > 0 ? key : null;
}

function mapUpstreamError(status, data) {
  const code = typeof data?.code === 'string' ? data.code : 'upstreamError';
  const upstreamMessage = typeof data?.message === 'string' ? data.message : '';

  if (status === 401 || status === 403) {
    return {
      status,
      code,
      message: 'NewsAPI authentication failed. Please check NEWSAPI_KEY in your environment variables.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      code,
      message: 'Daily request limit reached. NewsAPI Developer plan allows up to 100 requests per day.',
    };
  }
  if (status === 426) {
    return {
      status: 426,
      code,
      message:
        code === 'maximumResultsReached'
          ? 'Maximum results limit reached. NewsAPI Developer plan caps results at 100 articles.'
          : upstreamMessage || 'NewsAPI Developer plan restriction (HTTP 426).',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      code,
      message: upstreamMessage
        ? `Invalid request parameters. ${upstreamMessage}`
        : 'Invalid request parameters.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    code,
    message: upstreamMessage || `NewsAPI request failed with status ${status}.`,
  };
}

function normalizeArticles(rawArticles) {
  if (!Array.isArray(rawArticles)) return [];
  const seen = new Set();
  const normalized = [];

  for (const article of rawArticles) {
    if (!article || typeof article.url !== 'string' || article.url.trim() === '' || article.title === '[Removed]') {
      continue;
    }
    const cleanUrl = article.url.trim();
    if (seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);
    normalized.push({
      source: {
        id: article.source?.id ?? null,
        name: article.source?.name || 'Unknown Source',
      },
      author: typeof article.author === 'string' && article.author.trim() ? article.author.trim() : null,
      title: typeof article.title === 'string' && article.title.trim() ? article.title.trim() : 'Untitled Article',
      description: typeof article.description === 'string' ? article.description.trim() : null,
      url: cleanUrl,
      urlToImage: typeof article.urlToImage === 'string' && article.urlToImage.trim() ? article.urlToImage.trim() : null,
      publishedAt: typeof article.publishedAt === 'string' ? article.publishedAt : null,
      content: typeof article.content === 'string' ? article.content : null,
    });
  }

  return normalized;
}

async function fetchUpstream(endpointPath, params, apiKey) {
  const upstreamUrl = `${NEWSAPI_BASE}${endpointPath}?${params.toString()}`;
  const sanitizedLog = `${endpointPath}?${params.toString()}`;
  const upstreamRes = await fetch(upstreamUrl, {
    method: 'GET',
    headers: {
      'X-Api-Key': apiKey,
      Accept: 'application/json',
    },
  });
  const data = await upstreamRes.json().catch(() => ({}));
  console.info(`[proxy] GET ${sanitizedLog} -> ${upstreamRes.status}`);
  return { ok: upstreamRes.ok, status: upstreamRes.status, data };
}

export function getHealthPayload() {
  return {
    status: 'ok',
    service: 'news-reader-proxy',
    apiKeyConfigured: Boolean(getApiKey()),
    timestamp: new Date().toISOString(),
  };
}

export async function handleNewsQuery(rawQuery = {}) {
  const apiKey = getApiKey();
  const q = typeof rawQuery.q === 'string' ? rawQuery.q.trim() : '';
  const category = typeof rawQuery.category === 'string' && rawQuery.category.trim()
    ? rawQuery.category.trim().toLowerCase()
    : 'technology';
  const rawLang = typeof rawQuery.lang === 'string' ? rawQuery.lang.trim().toLowerCase() : 'ko';
  const lang = rawLang === 'en' ? 'en' : 'ko';
  const page = parsePositiveInt(rawQuery.page, 1);
  const pageSize = parsePositiveInt(rawQuery.pageSize, 3, 100);

  if (!apiKey) {
    console.warn('[proxy] GET /api/news -> 401 (apiKeyMissing)');
    return {
      status: 401,
      body: {
        status: 'error',
        code: 'apiKeyMissing',
        message: 'NewsAPI authentication failed: NEWSAPI_KEY is not configured on the server.',
      },
    };
  }

  const isSearch = q.length > 0;
  if (!isSearch && !ALLOWED_CATEGORIES.has(category)) {
    console.warn(`[proxy] GET /api/news -> 400 (invalidCategory=${category})`);
    return {
      status: 400,
      body: {
        status: 'error',
        code: 'parameterInvalid',
        message: `Invalid request parameters. Unsupported category "${category}".`,
      },
    };
  }

  const buildUpstreamRequest = (targetLang) => {
    const params = new URLSearchParams();
    if (targetLang === 'ko') {
      params.set('q', isSearch ? q : KOREAN_CATEGORY_QUERIES[category]);
      params.set('language', 'ko');
      params.set('sortBy', 'publishedAt');
      params.set('pageSize', String(pageSize));
      params.set('page', String(page));
      return { endpointPath: '/everything', params };
    }
    if (isSearch) {
      params.set('q', q);
      params.set('language', 'en');
      params.set('sortBy', 'publishedAt');
      params.set('pageSize', String(pageSize));
      params.set('page', String(page));
      return { endpointPath: '/everything', params };
    }
    params.set('country', 'us');
    params.set('category', category);
    params.set('pageSize', String(pageSize));
    params.set('page', String(page));
    return { endpointPath: '/top-headlines', params };
  };

  const primaryReq = buildUpstreamRequest(lang);

  try {
    const primary = await fetchUpstream(primaryReq.endpointPath, primaryReq.params, apiKey);

    if (!primary.ok || primary.data?.status === 'error') {
      const mapped = mapUpstreamError(primary.status, primary.data);
      return {
        status: mapped.status,
        body: {
          status: 'error',
          code: mapped.code,
          message: mapped.message,
        },
      };
    }

    let articles = normalizeArticles(primary.data.articles);
    let totalResults = typeof primary.data.totalResults === 'number' ? primary.data.totalResults : articles.length;
    let effectiveLang = lang;
    let fallbackFrom = null;

    // Korean-first fallback: if page 1 returns zero Korean articles, try English once.
    if (lang === 'ko' && page === 1 && articles.length === 0) {
      const fallbackReq = buildUpstreamRequest('en');
      const fallback = await fetchUpstream(fallbackReq.endpointPath, fallbackReq.params, apiKey);
      if (fallback.ok && fallback.data?.status !== 'error') {
        const fallbackArticles = normalizeArticles(fallback.data.articles);
        if (fallbackArticles.length > 0) {
          articles = fallbackArticles;
          totalResults = typeof fallback.data.totalResults === 'number'
            ? fallback.data.totalResults
            : fallbackArticles.length;
          effectiveLang = 'en';
          fallbackFrom = 'ko';
        }
      }
    }

    return {
      status: 200,
      body: {
        status: 'ok',
        mode: isSearch ? 'search' : 'category',
        language: effectiveLang,
        fallbackFrom,
        page,
        pageSize,
        totalResults,
        articles,
      },
    };
  } catch (err) {
    console.error(`[proxy] GET ${primaryReq.endpointPath}?${primaryReq.params.toString()} -> 502 (${err?.name || 'FetchError'})`);
    return {
      status: 502,
      body: {
        status: 'error',
        code: 'upstreamNetworkError',
        message: 'Failed to reach NewsAPI. Please check your network connection and try again.',
      },
    };
  }
}
