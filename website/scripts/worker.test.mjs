import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  handleRequest,
  isLegacyWordpressPath,
  SECURITY_HEADERS,
} from '../worker.js';

const CONTENT_SECURITY_POLICY = SECURITY_HEADERS['Content-Security-Policy'];
const PERMISSIONS_POLICY = SECURITY_HEADERS['Permissions-Policy'];

test('wrangler runs the worker before static assets so www can 301', () => {
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.match(toml, /run_worker_first\s*=\s*true/);
});

test('www.foodlaw.ai redirects to the apex and keeps path and query', async () => {
  let fetched = false;
  const response = await handleRequest(new Request('https://www.foodlaw.ai/faq/?x=1'), {
    ASSETS: {
      fetch() {
        fetched = true;
        throw new Error('assets should not be fetched');
      },
    },
  });
  assert.equal(fetched, false);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://foodlaw.ai/faq/?x=1');
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(response.headers.get(key), value);
  }
});

test('apex responses keep the body and gain security headers', async () => {
  const response = await handleRequest(new Request('https://foodlaw.ai/faq/'), {
    ASSETS: {
      fetch: async () => new Response('<html></html>', {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=300',
          'access-control-allow-origin': '*',
          'access-control-allow-credentials': 'true',
        },
      }),
    },
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '<html></html>');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=300');
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(response.headers.get(key), value);
  }
  assert.equal(response.headers.get('content-security-policy-report-only'), null);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal(response.headers.get('access-control-allow-credentials'), null);
  const csp = response.headers.get('content-security-policy');
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /script-src 'self' https:\/\/static\.cloudflareinsights\.com/);
  assert.match(csp, /connect-src 'self' https:\/\/cloudflareinsights\.com/);
  assert.match(response.headers.get('permissions-policy'), /camera=\(\)/);
  assert.match(response.headers.get('permissions-policy'), /microphone=\(\)/);
  assert.match(response.headers.get('permissions-policy'), /geolocation=\(\)/);
  assert.match(response.headers.get('permissions-policy'), /payment=\(\)/);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
});

test('HSTS max-age matches the foodlaw.ai zone (180 days, no preload)', () => {
  assert.equal(SECURITY_HEADERS['Strict-Transport-Security'], 'max-age=15552000; includeSubDomains');
});

// The <loc> values from website/src/pages/sitemap.xml.ts.
const SITEMAP_PATHS = [
  '/',
  '/en/',
  '/serwer-mcp/',
  '/en/mcp-server/',
  '/bezpieczenstwo/',
  '/en/security/',
  '/faq/',
  '/en/faq/',
  '/faq/czym-jest-prawo-zywnosciowe/',
  '/faq/jak-notyfikowac-suplement-diety/',
  '/faq/co-to-sa-oswiadczenia-zdrowotne/',
  '/faq/czym-jest-novel-food/',
  '/faq/jak-dziala-system-rasff/',
  '/en/faq/what-is-food-law/',
  '/en/faq/how-to-notify-a-food-supplement/',
  '/en/faq/what-are-health-claims/',
  '/en/faq/what-is-novel-food/',
  '/en/faq/how-does-rasff-work/',
  '/huby/',
  '/en/hubs/',
  '/huby/oswiadczenia-zdrowotne/',
  '/huby/suplementy-diety/',
  '/huby/nowa-zywnosc/',
  '/huby/znakowanie-zywnosci/',
  '/huby/prawo-zywnosciowe/',
  '/en/hubs/health-claims/',
  '/en/hubs/dietary-supplements/',
  '/en/hubs/novel-food/',
  '/en/hubs/food-labelling/',
  '/en/hubs/food-law/',
  '/supplemental/',
  '/rej/',
];

const LEGACY_URLS = [
  'https://foodlaw.ai/blog/',
  'https://foodlaw.ai/blog',
  'https://foodlaw.ai/blog/older-post/',
  'https://foodlaw.ai/blog/?p=1',
  'https://foodlaw.ai/hello-world/',
  'https://foodlaw.ai/hello-world',
  'https://foodlaw.ai/HELLO-WORLD/',
  'https://foodlaw.ai/category/uncategorized/',
  'https://foodlaw.ai/category/uncategorized',
  'https://foodlaw.ai/category/uncategorized/feed/',
  'https://foodlaw.ai/wp-content/',
  'https://foodlaw.ai/wp-content/uploads/2020/01/pic.jpg',
  'https://foodlaw.ai/wp-login.php',
  'https://foodlaw.ai/wp-login.php?redirect_to=/wp-admin/',
  'https://foodlaw.ai/WP-Login.PHP',
  'https://foodlaw.ai/xmlrpc.php',
  'https://foodlaw.ai/xmlrpc.php/',
  'https://foodlaw.ai/wp-cron.php',
  'https://foodlaw.ai/wp-config.php',
  'https://foodlaw.ai/wp-comments-post.php',
  'https://foodlaw.ai/%62log/',
];

function refusingAssets() {
  return {
    ASSETS: {
      fetch() {
        throw new Error('assets should not be fetched');
      },
    },
  };
}

test('legacy WordPress paths are 410 and are not redirected', async () => {
  assert.equal(SITEMAP_PATHS.length, 32);
  for (const url of LEGACY_URLS) {
    const response = await handleRequest(new Request(url), refusingAssets());
    assert.equal(response.status, 410, url);
    assert.equal(response.headers.get('location'), null, url);
    assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8', url);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=86400', url);
    assert.equal(await response.text(), 'Gone\n', url);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      assert.equal(response.headers.get(key), value, `${url} ${key}`);
    }
  }
});

test('www still 301s legacy paths to the apex instead of answering 410', async () => {
  const response = await handleRequest(new Request('https://www.foodlaw.ai/blog/?x=1'), refusingAssets());
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://foodlaw.ai/blog/?x=1');

  const login = await handleRequest(new Request('http://www.foodlaw.ai/wp-login.php'), refusingAssets());
  assert.equal(login.status, 301);
  assert.equal(login.headers.get('location'), 'http://foodlaw.ai/wp-login.php');
});

test('sitemap URLs, /rej, and other real paths are not 410', async () => {
  const passthrough = [
    ...SITEMAP_PATHS.map((path) => `https://foodlaw.ai${path}`),
    'https://foodlaw.ai/rej',
    'https://foodlaw.ai/?p=1',
    'https://foodlaw.ai/blog/../faq/',
    'https://foodlaw.ai/not-a-real-page/',
    'https://foodlaw.ai/category/news/',
    'https://foodlaw.ai/hello-world-extra/',
    'https://foodlaw.ai/wp-admin/',
    'https://foodlaw.ai/wp-includes/js/jquery.js',
    'https://foodlaw.ai/sitemap.xml',
    'https://foodlaw.ai/robots.txt',
    'https://foodlaw.ai/images/rej-hero.webp',
  ];

  for (const url of passthrough) {
    assert.equal(isLegacyWordpressPath(new URL(url).pathname), false, url);
    let fetched = 0;
    const response = await handleRequest(new Request(url), {
      ASSETS: {
        fetch: async () => {
          fetched += 1;
          return new Response('page', {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          });
        },
      },
    });
    assert.equal(fetched, 1, url);
    assert.equal(response.status, 200, url);
    assert.equal(await response.text(), 'page', url);
  }
});

function parseHeaderBlocks(text) {
  const blocks = [];
  let current = null;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!line.startsWith(' ') && !line.startsWith('\t')) {
      current = { path: line.trim(), headers: {} };
      blocks.push(current);
    } else if (current) {
      const splitAt = line.indexOf(':');
      current.headers[line.slice(0, splitAt).trim()] = line.slice(splitAt + 1).trim();
    }
  }
  return blocks;
}

test('static _headers match the worker policy and do not set HSTS or wildcard CORS on pages', () => {
  const blocks = parseHeaderBlocks(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'));
  const all = blocks.find((block) => block.path === '/*');
  assert.ok(all, '/* header block');
  assert.equal(all.headers['Content-Security-Policy'], CONTENT_SECURITY_POLICY);
  assert.equal(all.headers['Permissions-Policy'], PERMISSIONS_POLICY);
  assert.equal(all.headers['X-Frame-Options'], 'DENY');
  assert.equal(all.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(all.headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.equal(all.headers['Cross-Origin-Opener-Policy'], 'same-origin');
  assert.equal(all.headers['Strict-Transport-Security'], undefined);
  assert.equal(all.headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(blocks.some((block) => block.headers['Strict-Transport-Security']), false);

  for (const path of ['/llms.txt', '/llms-full.txt']) {
    const block = blocks.find((item) => item.path === path);
    assert.equal(block.headers['Access-Control-Allow-Origin'], '*');
    assert.equal(block.headers['Access-Control-Allow-Credentials'], undefined);
  }
  const pageBlocks = blocks.filter((block) => block.path === '/' || block.path === '/*.html');
  assert.equal(pageBlocks.length, 2);
  for (const block of pageBlocks) {
    assert.equal(block.headers['Access-Control-Allow-Origin'], undefined);
  }
});

test('security.txt Expires is a future timestamp and the file is not rewritten', () => {
  const text = readFileSync(new URL('../public/.well-known/security.txt', import.meta.url), 'utf8');
  const expires = text.match(/^Expires:\s*(.+)$/m)?.[1]?.trim();
  assert.ok(expires);
  assert.match(expires, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/);
  const when = Date.parse(expires);
  assert.ok(Number.isFinite(when));
  assert.ok(when > Date.now(), expires);
  assert.match(text, /^Contact: mailto:tomaszkrawczyk@supplemental\.pl$/m);
  assert.match(text, /^Canonical: https:\/\/foodlaw\.ai\/\.well-known\/security\.txt$/m);
  assert.match(text, /^Policy: https:\/\/foodlaw\.ai\/bezpieczenstwo\/$/m);
  assert.match(text, /^Policy: https:\/\/foodlaw\.ai\/en\/security\/$/m);
});

test('LLM corpus allows cross-origin GET and HTML 404s for those names do not', async () => {
  for (const path of ['/llms.txt', '/llms-full.txt', '/.well-known/llms.txt']) {
    let fetched = 0;
    const response = await handleRequest(new Request(`https://foodlaw.ai${path}`), {
      ASSETS: {
        fetch: async () => {
          fetched += 1;
          return new Response('corpus\n', {
            status: 200,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
          });
        },
      },
    });
    assert.equal(fetched, 1, path);
    assert.equal(await response.text(), 'corpus\n', path);
    assert.equal(response.headers.get('access-control-allow-origin'), '*', path);
    assert.equal(response.headers.get('access-control-allow-credentials'), null, path);
    assert.equal(response.headers.get('content-security-policy'), CONTENT_SECURITY_POLICY, path);
  }

  const htmlMiss = await handleRequest(new Request('https://foodlaw.ai/.well-known/llms-full.txt'), {
    ASSETS: {
      fetch: async () => new Response('<html>missing</html>', {
        status: 404,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
    },
  });
  assert.equal(htmlMiss.status, 404);
  assert.equal(await htmlMiss.text(), '<html>missing</html>');
  assert.equal(htmlMiss.headers.get('access-control-allow-origin'), null);
});

test('LLM corpus preflight is 204 and does not read assets', async () => {
  const response = await handleRequest(new Request('https://foodlaw.ai/llms.txt', { method: 'OPTIONS' }), refusingAssets());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal(response.headers.get('access-control-allow-credentials'), null);
  assert.match(response.headers.get('access-control-allow-methods'), /GET/);
  assert.equal(response.headers.get('strict-transport-security'), SECURITY_HEADERS['Strict-Transport-Security']);
});

test('AI Search is passed through to assets with its body and upstream CORS intact', async () => {
  let fetched = 0;
  const response = await handleRequest(new Request('https://foodlaw.ai/.well-known/search?q=claims'), {
    ASSETS: {
      fetch: async (request) => {
        fetched += 1;
        assert.equal(new URL(request.url).pathname, '/.well-known/search');
        return new Response('# Search results\n', {
          status: 200,
          headers: {
            'content-type': 'text/markdown; charset=utf-8',
            'access-control-allow-origin': '*',
          },
        });
      },
    },
  });
  assert.equal(fetched, 1);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '# Search results\n');
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal(response.headers.get('content-security-policy'), CONTENT_SECURITY_POLICY);
});

test('security.txt is served from assets without wildcard CORS', async () => {
  const response = await handleRequest(new Request('https://foodlaw.ai/.well-known/security.txt'), {
    ASSETS: {
      fetch: async () => new Response('Contact: mailto:tomaszkrawczyk@supplemental.pl\n', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' },
      }),
    },
  });
  assert.match(await response.text(), /^Contact: /);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('/rej without a slash still returns the asset redirect', async () => {
  let fetched = 0;
  const response = await handleRequest(new Request('https://foodlaw.ai/rej'), {
    ASSETS: {
      fetch: async () => {
        fetched += 1;
        return new Response(null, { status: 307, headers: { location: '/rej/' } });
      },
    },
  });
  assert.equal(fetched, 1);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('location'), '/rej/');
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(response.headers.get(key), value);
  }
});
