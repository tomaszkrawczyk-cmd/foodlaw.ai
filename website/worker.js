// foodlaw.ai and www.foodlaw.ai are this site.
// supplemental.pl is a separate site; never redirect to it.
// This redirect runs only when worker.js runs. Static assets are served first
// unless wrangler.toml sets assets.run_worker_first = true.
// Legacy WordPress URLs are 410 from this worker, with no Location header.
// www → apex still happens first. Sitemap URLs and /rej are not in this set,
// so /rej keeps the asset trailing-slash redirect.
//
// /.well-known/search is Cloudflare AI Search. The edge answers it before this
// worker. Do not synthesize a body for that path; if a request reaches the
// worker, pass it through to assets and keep any CORS header it already has.

// Inventory of what a browser actually loads (Accept: text/html), December 2026:
// - one same-origin stylesheet (/_astro/*.css); no url(), no @font-face, no data: URIs
// - same-origin images and favicon
// - JSON-LD (type=application/ld+json), which is not an executable script
// - Cloudflare Web Analytics, injected at the edge, not in the Astro source:
//   script https://static.cloudflareinsights.com/beacon.min.js
//   sendBeacon/XHR https://cloudflareinsights.com/cdn-cgi/rum
// - Cloudflare Speculation-Rules: /cdn-cgi/speculation (same origin, covered by 'self')
// No iframes, forms, inline handlers, style attributes, chat widget, or other beacons.
// Links to app.foodlaw.ai, nutrimetr.foodlaw.ai and supplemental.pl are navigations,
// so they are not script-src, connect-src or form-action.

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
  "media-src 'none'",
  "form-action 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "script-src-attr 'none'",
  "style-src 'self'",
  "style-src-attr 'none'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self' https://cloudflareinsights.com",
  'upgrade-insecure-requests',
].join('; ');

const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'autoplay=()',
  'bluetooth=()',
  'camera=()',
  'display-capture=()',
  'encrypted-media=()',
  'fullscreen=()',
  'geolocation=()',
  'gyroscope=()',
  'hid=()',
  'idle-detection=()',
  'magnetometer=()',
  'microphone=()',
  'midi=()',
  'payment=()',
  'picture-in-picture=()',
  'publickey-credentials-get=()',
  'screen-wake-lock=()',
  'serial=()',
  'usb=()',
  'web-share=()',
  'xr-spatial-tracking=()',
  'interest-cohort=()',
].join(', ');

export const SECURITY_HEADERS = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': PERMISSIONS_POLICY,
  'Cross-Origin-Opener-Policy': 'same-origin',
  // Leave this value alone. Cloudflare's zone HSTS is what browsers receive.
  'Strict-Transport-Security': 'max-age=15552000; includeSubDomains',
};

// Cross-origin reads are intentional for the LLM corpus only.
// HTML pages must not send Access-Control-Allow-Origin.
const LLM_CORPUS_PATHS = new Set([
  '/llms.txt',
  '/llms-full.txt',
  '/.well-known/llms.txt',
  '/.well-known/llms-full.txt',
]);

// Matched with or without a trailing slash, and any path under them.
// /wp-*.php is only a site-root filename (wp-login.php, wp-cron.php, ...).
// xmlrpc.php does not match that glob; Search Console still requests it.
const LEGACY_WORDPRESS_PREFIXES = [
  '/blog',
  '/hello-world',
  '/category/uncategorized',
  '/wp-content',
];

function normalizePath(pathname) {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    path = pathname;
  }
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path;
}

export function isLegacyWordpressPath(pathname) {
  const path = normalizePath(pathname).toLowerCase();
  for (const prefix of LEGACY_WORDPRESS_PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return true;
  }
  if (path === '/xmlrpc.php') return true;
  return /^\/wp-[^/]+\.php$/.test(path);
}

function isLlmCorpusPath(pathname) {
  return LLM_CORPUS_PATHS.has(normalizePath(pathname));
}

function isAgentSearchPath(pathname) {
  return normalizePath(pathname) === '/.well-known/search';
}

function withSecurityHeaders(base) {
  const headers = new Headers(base || undefined);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  return headers;
}

function applyCorpusCors(headers) {
  headers.set('Access-Control-Allow-Origin', '*');
  headers.delete('Access-Control-Allow-Credentials');
  return headers;
}

function legacyGone() {
  const headers = withSecurityHeaders();
  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=86400');
  return new Response('Gone\n', { status: 410, headers });
}

export async function handleRequest(request, env) {
  const url = new URL(request.url);
  if (url.hostname === 'www.foodlaw.ai') {
    url.hostname = 'foodlaw.ai';
    const headers = withSecurityHeaders();
    headers.set('Location', url.toString());
    return new Response(null, { status: 301, headers });
  }

  if (isLegacyWordpressPath(url.pathname)) {
    return legacyGone();
  }

  if (isLlmCorpusPath(url.pathname) && request.method === 'OPTIONS') {
    const headers = withSecurityHeaders();
    applyCorpusCors(headers);
    headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Accept, Content-Type');
    headers.set('Access-Control-Max-Age', '86400');
    headers.set('Allow', 'GET, HEAD, OPTIONS');
    return new Response(null, { status: 204, headers });
  }

  const response = await env.ASSETS.fetch(request);
  const headers = withSecurityHeaders(response.headers);
  const contentType = headers.get('content-type') || '';
  if (isLlmCorpusPath(url.pathname) && !contentType.toLowerCase().includes('text/html')) {
    applyCorpusCors(headers);
  } else if (!isAgentSearchPath(url.pathname)) {
    // HTML and other same-origin files are not a cross-origin API.
    // Keep whatever CORS the AI Search edge added, if this request reached us.
    headers.delete('Access-Control-Allow-Origin');
    headers.delete('Access-Control-Allow-Credentials');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  fetch: handleRequest,
};
