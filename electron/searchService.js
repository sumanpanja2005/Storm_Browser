const fs = require('fs');
const path = require('path');
const {
  isAllowedWebUrl,
  buildWebSearchUrl,
  DEFAULT_SEARCH_ENGINE,
  SEARCH_ENGINES,
  normalizeSearchEngine,
} = require('./urlResolver');

const SUPPORTED_CATEGORIES = new Set(['all', 'images', 'videos', 'news']);
const REQUEST_TIMEOUT_MS = 12000;

/**
 * Load optional .env key/value pairs into process.env (main process only).
 * Existing environment variables take precedence.
 */
function loadMainEnvFile() {
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      let val = trimmed.slice(eqIndex + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore malformed optional .env file
  }
}

loadMainEnvFile();

function buildGoogleFallbackUrl(query, category = 'all') {
  return buildWebSearchUrl(query, category, 'google');
}

function extractDomain(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function formatDisplayUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.hostname.replace(/^www\./, '')}${cleanPath}`;
  } catch {
    return rawUrl;
  }
}

function buildFaviconUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}/favicon.ico`;
  } catch {
    return '';
  }
}

function sanitizeResultItem(item, fallbackCategory = 'all') {
  if (!item || !isAllowedWebUrl(item.url)) return null;
  const domain = item.domain || extractDomain(item.url);
  return {
    id: String(item.id || `${domain}-${Math.random().toString(36).slice(2, 8)}`),
    title: String(item.title || domain || item.url).trim(),
    url: item.url,
    displayUrl: String(item.displayUrl || formatDisplayUrl(item.url)),
    domain,
    favicon: isAllowedWebUrl(item.favicon) ? item.favicon : buildFaviconUrl(item.url),
    snippet: String(item.snippet || '').trim(),
    category: SUPPORTED_CATEGORIES.has(item.category) ? item.category : fallbackCategory,
    thumbnailUrl: isAllowedWebUrl(item.thumbnailUrl) ? item.thumbnailUrl : '',
    publishedAt: item.publishedAt ? String(item.publishedAt) : '',
    sourceName: item.sourceName ? String(item.sourceName) : domain,
    duration: item.duration ? String(item.duration) : '',
  };
}

/**
 * Serper.dev Google Search API adapter (Main Process only).
 */
async function querySerperProvider({ query, category, page, apiKey }) {
  const endpointMap = {
    all: 'https://google.serper.dev/search',
    images: 'https://google.serper.dev/images',
    videos: 'https://google.serper.dev/videos',
    news: 'https://google.serper.dev/news',
  };

  const response = await fetch(endpointMap[category] || endpointMap.all, {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ q: query, page }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Serper API returned HTTP ${response.status}`);
  }

  const data = await response.json();
  let rawItems = [];

  if (category === 'images' && Array.isArray(data.images)) {
    rawItems = data.images.map((item, idx) => ({
      id: `serper-img-${page}-${idx}`,
      title: item.title,
      url: item.link || item.imageUrl,
      snippet: item.source || item.domain || 'Image result',
      thumbnailUrl: item.thumbnailUrl || item.imageUrl,
      sourceName: item.source,
      category: 'images',
    }));
  } else if (category === 'videos' && Array.isArray(data.videos)) {
    rawItems = data.videos.map((item, idx) => ({
      id: `serper-vid-${page}-${idx}`,
      title: item.title,
      url: item.link,
      snippet: item.snippet || `${item.channel || ''} ${item.date || ''}`.trim(),
      thumbnailUrl: item.imageUrl,
      duration: item.duration,
      publishedAt: item.date,
      sourceName: item.channel || item.source,
      category: 'videos',
    }));
  } else if (category === 'news' && Array.isArray(data.news)) {
    rawItems = data.news.map((item, idx) => ({
      id: `serper-news-${page}-${idx}`,
      title: item.title,
      url: item.link,
      snippet: item.snippet,
      thumbnailUrl: item.imageUrl,
      publishedAt: item.date,
      sourceName: item.source,
      category: 'news',
    }));
  } else if (Array.isArray(data.organic)) {
    rawItems = data.organic.map((item, idx) => ({
      id: `serper-web-${page}-${idx}`,
      title: item.title,
      url: item.link,
      snippet: item.snippet,
      publishedAt: item.date,
      category: 'all',
    }));
  }

  const results = rawItems.map((r) => sanitizeResultItem(r, category)).filter(Boolean);
  return {
    results,
    hasMore: results.length >= 8 && page < 5,
    provider: {
      id: 'serper',
      name: 'Google Search via Serper API',
      isMock: false,
      notice: null,
    },
  };
}

/**
 * Brave Search API adapter (Main Process only).
 */
async function queryBraveProvider({ query, category, page, apiKey }) {
  const endpointMap = {
    all: 'https://api.search.brave.com/res/v1/web/search',
    images: 'https://api.search.brave.com/res/v1/images/search',
    videos: 'https://api.search.brave.com/res/v1/videos/search',
    news: 'https://api.search.brave.com/res/v1/news/search',
  };

  const url = new URL(endpointMap[category] || endpointMap.all);
  url.searchParams.set('q', query);
  url.searchParams.set('count', '10');
  if (category === 'all' && page > 1) {
    url.searchParams.set('offset', String(page - 1));
  }

  const response = await fetch(url.href, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'X-Subscription-Token': apiKey,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Brave Search API returned HTTP ${response.status}`);
  }

  const data = await response.json();
  let rawItems = [];

  if (category === 'images' && Array.isArray(data.results)) {
    rawItems = data.results.map((item, idx) => ({
      id: `brave-img-${page}-${idx}`,
      title: item.title,
      url: item.url,
      snippet: item.source || 'Image result',
      thumbnailUrl: item.thumbnail?.src || item.properties?.url,
      sourceName: item.source,
      category: 'images',
    }));
  } else if (category === 'videos' && Array.isArray(data.results)) {
    rawItems = data.results.map((item, idx) => ({
      id: `brave-vid-${page}-${idx}`,
      title: item.title,
      url: item.url,
      snippet: item.description,
      thumbnailUrl: item.thumbnail?.src,
      duration: item.video?.duration,
      publishedAt: item.age,
      sourceName: item.video?.creator || item.meta_url?.hostname,
      category: 'videos',
    }));
  } else if (category === 'news' && Array.isArray(data.results)) {
    rawItems = data.results.map((item, idx) => ({
      id: `brave-news-${page}-${idx}`,
      title: item.title,
      url: item.url,
      snippet: item.description,
      thumbnailUrl: item.thumbnail?.src,
      publishedAt: item.age,
      sourceName: item.meta_url?.hostname,
      category: 'news',
    }));
  } else if (Array.isArray(data.web?.results)) {
    rawItems = data.web.results.map((item, idx) => ({
      id: `brave-web-${page}-${idx}`,
      title: item.title,
      url: item.url,
      snippet: item.description,
      favicon: item.profile?.img,
      publishedAt: item.age,
      category: 'all',
    }));
  }

  const results = rawItems.map((r) => sanitizeResultItem(r, category)).filter(Boolean);
  return {
    results,
    hasMore: category === 'all' && results.length >= 8 && page < 5,
    provider: {
      id: 'brave',
      name: 'Brave Search API',
      isMock: false,
      notice: null,
    },
  };
}

/**
 * Legacy Google Custom Search JSON API adapter (for existing keys prior to Jan 1, 2027 sunset).
 */
async function queryGoogleCseProvider({ query, category, page, apiKey, cseId }) {
  if (category === 'videos' || category === 'news') {
    throw new Error(`Google Custom Search JSON API does not provide a dedicated ${category} endpoint.`);
  }

  const start = (page - 1) * 10 + 1;
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', apiKey);
  url.searchParams.set('cx', cseId);
  url.searchParams.set('q', query);
  url.searchParams.set('start', String(start));
  if (category === 'images') {
    url.searchParams.set('searchType', 'image');
  }

  const response = await fetch(url.href, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Google Custom Search API returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const items = Array.isArray(data.items) ? data.items : [];
  const rawItems = items.map((item, idx) => ({
    id: `gcse-${category}-${page}-${idx}`,
    title: item.title,
    url: item.link,
    snippet: item.snippet,
    thumbnailUrl: item.image?.thumbnailLink || item.pagemap?.cse_thumbnail?.[0]?.src,
    category,
  }));

  const results = rawItems.map((r) => sanitizeResultItem(r, category)).filter(Boolean);
  return {
    results,
    hasMore: Boolean(data.queries?.nextPage?.length) && page < 5,
    provider: {
      id: 'google-cse',
      name: 'Google Custom Search JSON API (Legacy)',
      isMock: false,
      notice: null,
    },
  };
}

/**
 * Development-only mock provider used ONLY when no live API key is configured in dev mode.
 * Clearly labelled as mock data and points to real public websites for end-to-end Chromium testing.
 */
function queryDevelopmentMockProvider({ query, category, page }) {
  const encoded = encodeURIComponent(query);

  const catalogByCategory = {
    all: [
      {
        title: `${query} — Wikipedia`,
        url: `https://en.wikipedia.org/wiki/Special:Search?search=${encoded}`,
        snippet: `Sample development placeholder referencing Wikipedia articles related to "${query}".`,
      },
      {
        title: `${query} — MDN Web Docs`,
        url: `https://developer.mozilla.org/en-US/search?q=${encoded}`,
        snippet: `Sample development placeholder referencing MDN technical documentation for "${query}".`,
      },
      {
        title: `${query} Repositories — GitHub`,
        url: `https://github.com/search?q=${encoded}&type=repositories`,
        snippet: `Sample development placeholder referencing open-source repositories matching "${query}".`,
      },
      {
        title: `${query} Questions — Stack Overflow`,
        url: `https://stackoverflow.com/search?q=${encoded}`,
        snippet: `Sample development placeholder referencing developer Q&A discussions for "${query}".`,
      },
      {
        title: `${query} — YouTube`,
        url: `https://www.youtube.com/results?search_query=${encoded}`,
        snippet: `Sample development placeholder referencing video guides and talks on "${query}".`,
      },
      {
        title: `Python.org Documentation & Guides`,
        url: 'https://www.python.org/',
        snippet: `Sample development placeholder referencing an official language portal relevant to "${query}".`,
      },
    ],
    images: [
      {
        title: `${query} — Wikimedia Commons`,
        url: `https://commons.wikimedia.org/w/index.php?search=${encoded}&title=Special:MediaSearch&type=image`,
        snippet: `Openly licensed media and illustrations related to "${query}".`,
        sourceName: 'Wikimedia Commons',
      },
      {
        title: `${query} — Unsplash`,
        url: `https://unsplash.com/s/photos/${encoded}`,
        snippet: `High-resolution photography search results for "${query}".`,
        sourceName: 'Unsplash',
      },
      {
        title: `${query} — Pexels`,
        url: `https://www.pexels.com/search/${encoded}/`,
        snippet: `Curated stock images matching "${query}".`,
        sourceName: 'Pexels',
      },
    ],
    videos: [
      {
        title: `${query} — YouTube Video Results`,
        url: `https://www.youtube.com/results?search_query=${encoded}`,
        snippet: `Watch tutorials, deep dives, and talks covering "${query}".`,
        duration: '12:40',
        publishedAt: 'Sample',
        sourceName: 'YouTube',
      },
      {
        title: `${query} — Vimeo`,
        url: `https://vimeo.com/search?q=${encoded}`,
        snippet: `Independent video presentations and showcases for "${query}".`,
        duration: '08:15',
        publishedAt: 'Sample',
        sourceName: 'Vimeo',
      },
    ],
    news: [
      {
        title: `${query} — Hacker News Discussions`,
        url: `https://hn.algolia.com/?q=${encoded}`,
        snippet: `Recent community news threads and commentary mentioning "${query}".`,
        publishedAt: 'Sample',
        sourceName: 'Hacker News',
      },
      {
        title: `${query} — Reuters`,
        url: `https://www.reuters.com/site-search/?query=${encoded}`,
        snippet: `Global news coverage and reporting related to "${query}".`,
        publishedAt: 'Sample',
        sourceName: 'Reuters',
      },
    ],
  };

  const baseList = catalogByCategory[category] || catalogByCategory.all;
  const pageSize = 4;
  const start = (page - 1) * pageSize;
  const slice = baseList.slice(start, start + pageSize);

  const results = slice
    .map((item, idx) =>
      sanitizeResultItem(
        {
          id: `mock-${category}-p${page}-${idx}`,
          ...item,
          category,
        },
        category
      )
    )
    .filter(Boolean);

  return {
    results,
    hasMore: start + pageSize < baseList.length,
    provider: {
      id: 'mock-dev',
      name: 'Development Mock Provider',
      isMock: true,
      notice:
        'Development Mock Data — No live search API key is configured. Results are development placeholders; configure STORM_BRAVE_API_KEY or STORM_SERPER_API_KEY in .env for live results, or open Google Search directly.',
    },
  };
}

class SearchService {
  constructor({ isDev = false, defaultSearchEngine = DEFAULT_SEARCH_ENGINE } = {}) {
    this.isDev = Boolean(isDev);
    this.defaultSearchEngine = normalizeSearchEngine(defaultSearchEngine);
  }

  setDefaultSearchEngine(engineId) {
    this.defaultSearchEngine = normalizeSearchEngine(engineId);
    return this.defaultSearchEngine;
  }

  getDefaultSearchEngine() {
    return this.defaultSearchEngine;
  }

  getConfiguredApiProviderId() {
    const preferred = (process.env.STORM_SEARCH_PROVIDER || '').trim().toLowerCase();
    if ((preferred === 'serper' || !preferred) && process.env.STORM_SERPER_API_KEY) {
      return 'serper';
    }
    if ((preferred === 'brave' || !preferred) && process.env.STORM_BRAVE_API_KEY) {
      return 'brave';
    }
    if (
      (preferred === 'google-cse' || !preferred) &&
      process.env.STORM_GOOGLE_API_KEY &&
      process.env.STORM_GOOGLE_CSE_ID
    ) {
      return 'google-cse';
    }
    return null;
  }

  hasConfiguredProvider() {
    return Boolean(this.getConfiguredApiProviderId());
  }

  getConfiguredProviderInfo(engineId = this.defaultSearchEngine) {
    const apiProvider = this.getConfiguredApiProviderId();
    if (apiProvider === 'serper') {
      return { id: 'serper', name: 'Google Search via Serper API', configured: true };
    }
    if (apiProvider === 'brave') {
      return { id: 'brave', name: 'Brave Search API', configured: true };
    }
    if (apiProvider === 'google-cse') {
      return { id: 'google-cse', name: 'Google Custom Search JSON API (Legacy)', configured: true };
    }
    const engine = SEARCH_ENGINES[normalizeSearchEngine(engineId)];
    return {
      id: this.isDev ? 'mock-dev' : `web-${engine.id}`,
      name: this.isDev ? 'Development Mock Provider' : `${engine.label} Web Search`,
      configured: false,
    };
  }

  /**
   * Execute a search query through the configured provider.
   * Secrets remain strictly in the Main Process.
   */
  async search({ query, category = 'all', page = 1, engine = this.defaultSearchEngine }) {
    const cleanQuery = typeof query === 'string' ? query.trim() : '';
    const safeCategory = SUPPORTED_CATEGORIES.has(category) ? category : 'all';
    const safePage = Number.isInteger(page) && page >= 1 && page <= 10 ? page : 1;
    const safeEngine = normalizeSearchEngine(engine);
    const fallbackSearchUrl = buildWebSearchUrl(cleanQuery || 'storm', safeCategory, safeEngine);

    if (!cleanQuery) {
      return {
        ok: false,
        query: '',
        category: safeCategory,
        page: safePage,
        hasMore: false,
        results: [],
        error: 'Search query cannot be empty.',
        fallbackSearchUrl,
        shouldFallbackToWeb: false,
        provider: this.getConfiguredProviderInfo(safeEngine),
      };
    }

    const apiProvider = this.getConfiguredApiProviderId();

    try {
      let data = null;

      if (apiProvider === 'serper') {
        data = await querySerperProvider({
          query: cleanQuery,
          category: safeCategory,
          page: safePage,
          apiKey: process.env.STORM_SERPER_API_KEY,
        });
      } else if (apiProvider === 'brave') {
        data = await queryBraveProvider({
          query: cleanQuery,
          category: safeCategory,
          page: safePage,
          apiKey: process.env.STORM_BRAVE_API_KEY,
        });
      } else if (apiProvider === 'google-cse') {
        data = await queryGoogleCseProvider({
          query: cleanQuery,
          category: safeCategory,
          page: safePage,
          apiKey: process.env.STORM_GOOGLE_API_KEY,
          cseId: process.env.STORM_GOOGLE_CSE_ID,
        });
      } else if (this.isDev) {
        data = queryDevelopmentMockProvider({
          query: cleanQuery,
          category: safeCategory,
          page: safePage,
        });
      } else {
        return {
          ok: false,
          query: cleanQuery,
          category: safeCategory,
          page: safePage,
          hasMore: false,
          results: [],
          error: null,
          fallbackSearchUrl,
          shouldFallbackToWeb: true,
          provider: {
            id: `web-${safeEngine}`,
            name: `${SEARCH_ENGINES[safeEngine].label} Web Search`,
            isMock: false,
            notice: null,
          },
        };
      }

      return {
        ok: true,
        query: cleanQuery,
        category: safeCategory,
        page: safePage,
        hasMore: Boolean(data.hasMore),
        results: data.results,
        provider: data.provider,
        fallbackSearchUrl,
        shouldFallbackToWeb: false,
      };
    } catch (error) {
      return {
        ok: false,
        query: cleanQuery,
        category: safeCategory,
        page: safePage,
        hasMore: false,
        results: [],
        error: error?.message || 'Unable to retrieve search results from the configured provider.',
        fallbackSearchUrl,
        shouldFallbackToWeb: Boolean(apiProvider),
        provider: {
          ...this.getConfiguredProviderInfo(safeEngine),
          isMock: false,
          notice: null,
        },
      };
    }
  }
}

module.exports = {
  SearchService,
  SUPPORTED_CATEGORIES,
  SEARCH_ENGINES,
  DEFAULT_SEARCH_ENGINE,
  buildGoogleFallbackUrl,
  buildWebSearchUrl,
};
