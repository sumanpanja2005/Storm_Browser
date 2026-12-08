const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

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
  if (labels.some((label) => !label || !/^[a-z0-9-]+$/i.test(label) || label.startsWith('-') || label.endsWith('-'))) {
    return false;
  }
  const tld = labels[labels.length - 1];
  return /^[a-z]{2,}$/i.test(tld);
}

/**
 * Resolve user address/search input into a safe navigation URL.
 * Rejects dangerous schemes such as javascript:, file:, data:, or arbitrary custom protocols.
 *
 * @param {string} rawInput
 * @returns {{ ok: true, url: string, kind: 'url' | 'search' } | { ok: false, error: string }}
 */
function resolveNavigationInput(rawInput) {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Navigation input must be a string.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Navigation input cannot be empty.' };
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
        return { ok: true, url: parsed.href, kind: 'url' };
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
          return { ok: true, url: parsed.href, kind: 'url' };
        }
      } catch {
        // Fall through to search if URL construction fails
      }
    }
  }

  // Convert ordinary search queries into Google search URLs
  const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
  return { ok: true, url: searchUrl, kind: 'search' };
}

module.exports = {
  isAllowedWebUrl,
  resolveNavigationInput,
};
