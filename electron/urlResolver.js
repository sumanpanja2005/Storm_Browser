const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

const DEFAULT_SEARCH_ENGINE = 'google';

const SEARCH_ENGINES = Object.freeze({
  google: Object.freeze({
    id: 'google',
    label: 'Google',
    description: 'Google Web Search',
  }),
  duckduckgo: Object.freeze({
    id: 'duckduckgo',
    label: 'DuckDuckGo',
    description: 'Privacy-focused web search',
  }),
  brave: Object.freeze({
    id: 'brave',
    label: 'Brave Search',
    description: 'Independent privacy-first search',
  }),
});

function isValidSearchEngine(engineId) {
  return typeof engineId === 'string' && Object.prototype.hasOwnProperty.call(SEARCH_ENGINES, engineId);
}

function normalizeSearchEngine(engineId) {
  return isValidSearchEngine(engineId) ? engineId : DEFAULT_SEARCH_ENGINE;
}

/**
 * Build a direct browser search URL for the selected search engine and category.
 */
function buildWebSearchUrl(query, category = 'all', engineId = DEFAULT_SEARCH_ENGINE) {
  const q = encodeURIComponent(String(query || '').trim());
  const engine = normalizeSearchEngine(engineId);

  if (engine === 'duckduckgo') {
    if (category === 'images') return `https://duckduckgo.com/?q=${q}&iax=images&ia=images`;
    if (category === 'videos') return `https://duckduckgo.com/?q=${q}&iax=videos&ia=videos`;
    if (category === 'news') return `https://duckduckgo.com/?q=${q}&iar=news&ia=news`;
    return `https://duckduckgo.com/?q=${q}`;
  }

  if (engine === 'brave') {
    if (category === 'images') return `https://search.brave.com/images?q=${q}`;
    if (category === 'videos') return `https://search.brave.com/videos?q=${q}`;
    if (category === 'news') return `https://search.brave.com/news?q=${q}`;
    return `https://search.brave.com/search?q=${q}`;
  }

  if (category === 'images') return `https://www.google.com/search?tbm=isch&q=${q}`;
  if (category === 'videos') return `https://www.google.com/search?tbm=vid&q=${q}`;
  if (category === 'news') return `https://www.google.com/search?tbm=nws&q=${q}`;
  return `https://www.google.com/search?q=${q}`;
}

/**
 * Check whether an absolute URL uses a permitted web protocol (http/https only).
 */
function isAllowedWebUrl(targetUrl) {
  if (typeof targetUrl !== 'string' || !targetUrl.trim()) {
    return false;
  }
  try {
    const parsed = new URL(targetUrl.trim());
    return ALLOWED_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Determine whether a token looks like an IPv4 address or valid hostname/domain.
 */
function looksLikeHost(hostPortion) {
  if (!hostPortion || /\s/.test(hostPortion)) {
    return false;
  }

  const hostWithoutPort = hostPortion.split(':')[0].toLowerCase();
  if (hostWithoutPort === 'localhost') {
    return true;
  }

  // IPv4 check
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostWithoutPort)) {
    return hostWithoutPort.split('.').every((octet) => Number(octet) >= 0 && Number(octet) <= 255);
  }

  // Domain check: at least one dot, valid labels, non-numeric TLD of 2+ chars
  if (!hostWithoutPort.includes('.')) {
    return false;
  }
  const labels = hostWithoutPort.split('.');
  if (
    labels.some(
      (label) => !label || !/^[a-z0-9-]+$/i.test(label) || label.startsWith('-') || label.endsWith('-')
    )
  ) {
    return false;
  }
  const tld = labels[labels.length - 1];
  return /^[a-z]{2,}$/i.test(tld);
}

/**
 * Resolve user address/search input into an internal STORM route, safe web URL, or search query.
 * Rejects dangerous schemes such as javascript:, file:, data:, or arbitrary custom protocols.
 *
 * @param {string} rawInput
 * @returns {
 *   | { ok: true, kind: 'url', url: string }
 *   | { ok: true, kind: 'search', query: string, url: string }
 *   | { ok: true, kind: 'home' }
 *   | { ok: false, error: string }
 * }
 */
function resolveNavigationInput(rawInput, searchEngine = DEFAULT_SEARCH_ENGINE) {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Navigation input must be a string.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Navigation input cannot be empty.' };
  }

  // Handle explicit internal STORM pages cleanly
  if (trimmed.toLowerCase() === 'storm://home') {
    return { ok: true, kind: 'home' };
  }
  if (trimmed.toLowerCase().startsWith('storm://search')) {
    try {
      const parsed = new URL(trimmed);
      const q = (parsed.searchParams.get('q') || '').trim();
      if (!q) {
        return { ok: true, kind: 'home' };
      }
      return {
        ok: true,
        kind: 'search',
        query: q,
        url: buildWebSearchUrl(q, 'all', searchEngine),
      };
    } catch {
      return { ok: false, error: 'Malformed STORM search URL.' };
    }
  }

  // Detect explicit URL schemes (e.g., https:, http:, javascript:, file:, data:, custom:)
  // Ignore host:port patterns such as localhost:3000 or example.com:8080/path
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):(.*)$/);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    const remainder = schemeMatch[2];
    const isPortSuffix = /^\d+(\/.*|\?.*|#.*)?$/.test(remainder) && !remainder.startsWith('//');

    if (!isPortSuffix) {
      if (scheme !== 'http' && scheme !== 'https') {
        return {
          ok: false,
          error: `Blocked unsafe or unsupported URL scheme "${scheme}:".`,
        };
      }

      try {
        const parsed = new URL(trimmed);
        if (!ALLOWED_PROTOCOLS.has(parsed.protocol) || !parsed.hostname) {
          return { ok: false, error: 'Invalid HTTP/HTTPS URL.' };
        }
        return { ok: true, kind: 'url', url: parsed.href };
      } catch {
        return { ok: false, error: 'Malformed URL.' };
      }
    }
  }

  // Check for bare domain/host inputs (e.g. google.com, localhost:5173/path)
  if (!/\s/.test(trimmed)) {
    const candidateHost = trimmed.split('/')[0].split('?')[0].split('#')[0];
    if (looksLikeHost(candidateHost)) {
      const defaultScheme =
        candidateHost.toLowerCase().startsWith('localhost') ||
        candidateHost.startsWith('127.0.0.1')
          ? 'http://'
          : 'https://';
      try {
        const parsed = new URL(`${defaultScheme}${trimmed}`);
        if (ALLOWED_PROTOCOLS.has(parsed.protocol) && parsed.hostname) {
          return { ok: true, kind: 'url', url: parsed.href };
        }
      } catch {
        // Fall through to search if URL construction fails
      }
    }
  }

  // Ordinary search phrase -> STORM-native search query
  return {
    ok: true,
    kind: 'search',
    query: trimmed,
    url: buildWebSearchUrl(trimmed, 'all', searchEngine),
  };
}

module.exports = {
  isAllowedWebUrl,
  resolveNavigationInput,
  DEFAULT_SEARCH_ENGINE,
  SEARCH_ENGINES,
  isValidSearchEngine,
  normalizeSearchEngine,
  buildWebSearchUrl,
};
