/**
 * NetBounce gateway core tests — zero dependencies (node:test built-in).
 * Run with: npm test   (node --test tests/)
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  handleGatewayRequest,
  isEnforcing,
  readOriginMode,
  timingSafeEqual,
  secretMatches,
  readControlConfig,
  resolveAccessDecision,
  renderConnectionRefusedPage,
  fetchEdgeAccessStatus,
} from '../lib/netbounce-edge-core.js';

const CONTROL_ENV = {
  NETBOUNCE_GATEWAY_ENFORCE: 'true',
  NETBOUNCE_GATEWAY_SECRET: 'nb-vercel-crm-gw-9f4c2a8e71b3d605',
  NETBOUNCE_CONTROL_SUPABASE_URL: 'https://brbrhozeoysrnpotwiwh.supabase.co',
  NETBOUNCE_CONTROL_SUPABASE_ANON_KEY: 'sb_publishable_FyGkPmdT7vmo_OkwJjqJow_h_Al8C6a',
};

const HOST = 'tech-team-tracker.vercel.app';

function makeRequest(path = '/dashboard', headers = {}) {
  return new Request(`https://${HOST}${path}`, { headers });
}

/** Fake Control Center fetch returning a canned RPC payload. */
function fakeControl(rows, { ok = true, status = 200, capture = null } = {}) {
  return async (url, init) => {
    if (capture) {
      capture.url = url;
      capture.init = init;
    }
    if (!ok) return new Response('nope', { status });
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

// ---------------------------------------------------------------------------
// Feature gate
// ---------------------------------------------------------------------------
test('enforcement is OFF by default (missing / any non-"true" value)', () => {
  assert.equal(isEnforcing({}), false);
  assert.equal(isEnforcing({ NETBOUNCE_GATEWAY_ENFORCE: '' }), false);
  assert.equal(isEnforcing({ NETBOUNCE_GATEWAY_ENFORCE: 'false' }), false);
  assert.equal(isEnforcing({ NETBOUNCE_GATEWAY_ENFORCE: '1' }), false);
  assert.equal(isEnforcing({ NETBOUNCE_GATEWAY_ENFORCE: 'TRUE' }), true);
  assert.equal(isEnforcing({ NETBOUNCE_GATEWAY_ENFORCE: 'true' }), true);
});

test('gate OFF passes every request without touching the Control Center', async () => {
  let called = false;
  const result = await handleGatewayRequest(makeRequest('/'), {}, {
    mode: 'direct',
    fetchImpl: async () => {
      called = true;
      return new Response('[]', { status: 200 });
    },
  });
  assert.equal(result.action, 'pass');
  assert.equal(result.reason, 'enforce-off');
  assert.equal(called, false, 'Control Center must not be called while gated OFF');
});

test('gate OFF also passes the probe header', async () => {
  const result = await handleGatewayRequest(makeRequest('/', { 'x-edge-gate-probe': '1' }), {}, {
    mode: 'direct',
  });
  assert.equal(result.action, 'pass');
});

// ---------------------------------------------------------------------------
// Constant-time secret comparison
// ---------------------------------------------------------------------------
test('timingSafeEqual matches only identical strings', () => {
  assert.equal(timingSafeEqual('abc123', 'abc123'), true);
  assert.equal(timingSafeEqual('abc123', 'abc124'), false);
  assert.equal(timingSafeEqual('abc', 'abc123'), false);
  assert.equal(timingSafeEqual('', ''), true);
});

test('secretMatches rejects empty/missing values', () => {
  assert.equal(secretMatches('', 'secret'), false);
  assert.equal(secretMatches('secret', ''), false);
  assert.equal(secretMatches(undefined, 'secret'), false);
  assert.equal(secretMatches('secret', undefined), false);
  assert.equal(secretMatches('secret', 'secret'), true);
});

// ---------------------------------------------------------------------------
// Control Center config
// ---------------------------------------------------------------------------
test('control config readiness requires both URL and anon key', () => {
  assert.equal(readControlConfig({}).ready, false);
  assert.equal(readControlConfig({ NETBOUNCE_CONTROL_SUPABASE_URL: CONTROL_ENV.NETBOUNCE_CONTROL_SUPABASE_URL }).ready, false);
  assert.equal(readControlConfig({ NETBOUNCE_CONTROL_SUPABASE_ANON_KEY: 'k' }).ready, false);
  const ok = readControlConfig(CONTROL_ENV);
  assert.equal(ok.ready, true);
  assert.equal(ok.url, 'https://brbrhozeoysrnpotwiwh.supabase.co');
});

// ---------------------------------------------------------------------------
// Probe behaviour
// ---------------------------------------------------------------------------
test('probe with valid secret + configured Control Center returns 204 ready', async () => {
  const result = await handleGatewayRequest(
    makeRequest('/', { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': CONTROL_ENV.NETBOUNCE_GATEWAY_SECRET }),
    CONTROL_ENV,
    { mode: 'direct' },
  );
  assert.equal(result.action, 'respond');
  assert.equal(result.response.status, 204);
  assert.equal(result.response.headers.get('x-edge-gate-status'), 'ready');
  assert.equal(result.response.headers.get('cache-control'), 'no-store');
});

test('probe with wrong secret returns neutral 403', async () => {
  const result = await handleGatewayRequest(
    makeRequest('/', { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': 'wrong' }),
    CONTROL_ENV,
    { mode: 'direct' },
  );
  assert.equal(result.response.status, 403);
  const body = await result.response.text();
  assert.equal(body, 'Forbidden');
  assert.doesNotMatch(body, /netbounce/i);
});

test('probe without secret returns neutral 403', async () => {
  const result = await handleGatewayRequest(
    makeRequest('/', { 'x-edge-gate-probe': '1' }),
    CONTROL_ENV,
    { mode: 'direct' },
  );
  assert.equal(result.response.status, 403);
});

test('probe with valid secret but missing Control Center env reports unconfigured', async () => {
  const env = { NETBOUNCE_GATEWAY_ENFORCE: 'true', NETBOUNCE_GATEWAY_SECRET: 'shh' };
  const result = await handleGatewayRequest(
    makeRequest('/', { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': 'shh' }),
    env,
    { mode: 'direct' },
  );
  assert.equal(result.response.status, 503);
  assert.equal(result.response.headers.get('x-edge-gate-status'), 'unconfigured');
});

// ---------------------------------------------------------------------------
// Live ON/OFF decisions (direct mode)
// ---------------------------------------------------------------------------
test('direct mode: registered + ACTIVE + OFF blocks with branded-free 503', async () => {
  const capture = {};
  const result = await handleGatewayRequest(
    makeRequest('/dashboard'),
    CONTROL_ENV,
    { mode: 'direct', fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'OFF' }], { capture }) },
  );

  assert.equal(result.action, 'respond');
  assert.equal(result.response.status, 503);
  assert.equal(result.response.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(
    result.response.headers.get('cache-control'),
    'no-store, no-cache, must-revalidate, max-age=0',
  );

  // RPC contract
  assert.equal(capture.url, 'https://brbrhozeoysrnpotwiwh.supabase.co/rest/v1/rpc/get_edge_access_status');
  assert.equal(capture.init.method, 'POST');
  assert.equal(capture.init.headers.apikey, CONTROL_ENV.NETBOUNCE_CONTROL_SUPABASE_ANON_KEY);
  assert.equal(capture.init.headers.Authorization, `Bearer ${CONTROL_ENV.NETBOUNCE_CONTROL_SUPABASE_ANON_KEY}`);
  assert.equal(capture.init.headers['Content-Type'], 'application/json');
  assert.equal(capture.init.cache, 'no-store');
  assert.deepEqual(JSON.parse(capture.init.body), { target_hostname: HOST });

  const html = await result.response.text();
  assert.match(html, /<title>tech-team-tracker\.vercel\.app<\/title>/);
  assert.match(html, /This site can\u2019t be reached/);
  assert.match(html, /<strong>tech-team-tracker\.vercel\.app<\/strong> refused to connect\./);
  assert.match(html, /Try:/);
  assert.match(html, /Checking the connection/);
  assert.match(html, /Checking the proxy and the firewall/);
  assert.match(html, /ERR_CONNECTION_REFUSED/);
  assert.match(html, />Details</);
  assert.match(html, />Reload</);
});

test('blocked page carries zero product branding (html + headers)', async () => {
  const result = await handleGatewayRequest(
    makeRequest('/'),
    CONTROL_ENV,
    { mode: 'direct', fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'OFF' }]) },
  );
  const html = (await result.response.text()).toLowerCase();
  const headers = [...result.response.headers.entries()].flat().join(' ').toLowerCase();
  ['netbounce', 'nb-', 'control center', 'gateway', 'supabase', 'edge-gate'].forEach((token) => {
    assert.equal(html.includes(token), false, `html must not contain "${token}"`);
    assert.equal(headers.includes(token), false, `headers must not contain "${token}"`);
  });
});

test('direct mode: ACTIVE + ON passes through', async () => {
  const result = await handleGatewayRequest(makeRequest('/dashboard'), CONTROL_ENV, {
    mode: 'direct',
    fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'ON' }]),
  });
  assert.equal(result.action, 'pass');
  assert.equal(result.reason, 'access-on-or-unregistered');
});

test('direct mode: registration PENDING passes through (safe during setup)', async () => {
  const result = await handleGatewayRequest(makeRequest('/dashboard'), CONTROL_ENV, {
    mode: 'direct',
    fetchImpl: fakeControl([{ registration_status: 'PENDING', access_status: 'OFF' }]),
  });
  assert.equal(result.action, 'pass');
});

test('direct mode: empty rows (unregistered host) passes through', async () => {
  for (const rows of [[], null, undefined]) {
    const result = await handleGatewayRequest(makeRequest('/'), CONTROL_ENV, {
      mode: 'direct',
      fetchImpl: fakeControl(rows),
    });
    assert.equal(result.action, 'pass', `rows=${JSON.stringify(rows)} must pass`);
  }
});

test('direct mode: visitor is NOT blocked by a missing origin secret', async () => {
  // No x-netbounce-gateway-secret header at all.
  const result = await handleGatewayRequest(makeRequest('/dashboard'), CONTROL_ENV, {
    mode: 'direct',
    fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'ON' }]),
  });
  assert.equal(result.action, 'pass');
});

test('direct mode fails OPEN when the Control Center errors or times out', async () => {
  const httpError = await handleGatewayRequest(makeRequest('/'), CONTROL_ENV, {
    mode: 'direct',
    fetchImpl: fakeControl(null, { ok: false, status: 500 }),
  });
  assert.equal(httpError.action, 'pass');

  const networkError = await handleGatewayRequest(makeRequest('/'), CONTROL_ENV, {
    mode: 'direct',
    fetchImpl: async () => {
      throw new Error('ECONNRESET');
    },
  });
  assert.equal(networkError.action, 'pass');

  const hanging = await handleGatewayRequest(makeRequest('/'), CONTROL_ENV, {
    mode: 'direct',
    timeoutMs: 25,
    fetchImpl: () => new Promise(() => {}),
  });
  assert.equal(hanging.action, 'pass');
  assert.equal(hanging.reason, 'control-fetch-error');
});

test('direct mode passes when Control Center env is missing (setup window)', async () => {
  const env = { NETBOUNCE_GATEWAY_ENFORCE: 'true', NETBOUNCE_GATEWAY_SECRET: 'shh' };
  const result = await handleGatewayRequest(makeRequest('/'), env, { mode: 'direct' });
  assert.equal(result.action, 'pass');
  assert.equal(result.reason, 'control-not-configured');
});

// ---------------------------------------------------------------------------
// Cloudflare-fronted origin mode (AWS / Express)
// ---------------------------------------------------------------------------
test('cloudflare mode requires the origin secret on every request', async () => {
  const env = { ...CONTROL_ENV, NETBOUNCE_ORIGIN_MODE: 'cloudflare' };
  const blocked = await handleGatewayRequest(makeRequest('/dashboard'), env, { mode: 'cloudflare' });
  assert.equal(blocked.response.status, 403);

  const passed = await handleGatewayRequest(
    makeRequest('/dashboard', { 'x-netbounce-gateway-secret': env.NETBOUNCE_GATEWAY_SECRET }),
    env,
    { mode: 'cloudflare' },
  );
  assert.equal(passed.action, 'pass');
});

test('cloudflare mode lets the health check path answer 200-399 when secret matches', async () => {
  const env = { ...CONTROL_ENV, NETBOUNCE_ORIGIN_MODE: 'cloudflare' };
  const result = await handleGatewayRequest(
    makeRequest('/api/health', { 'x-netbounce-gateway-secret': env.NETBOUNCE_GATEWAY_SECRET }),
    env,
    { mode: 'cloudflare', healthPath: '/api/health' },
  );
  assert.equal(result.action, 'pass');
  assert.equal(result.reason, 'origin-health-authorized');

  const anonymous = await handleGatewayRequest(makeRequest('/api/health'), env, { mode: 'cloudflare' });
  assert.equal(anonymous.response.status, 403);
});

test('origin mode defaults to cloudflare and accepts "direct"', () => {
  assert.equal(readOriginMode({}), 'cloudflare');
  assert.equal(readOriginMode({ NETBOUNCE_ORIGIN_MODE: 'nonsense' }), 'cloudflare');
  assert.equal(readOriginMode({ NETBOUNCE_ORIGIN_MODE: 'DIRECT' }), 'direct');
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
test('resolveAccessDecision only blocks on ACTIVE + OFF', () => {
  assert.equal(resolveAccessDecision([{ registration_status: 'ACTIVE', access_status: 'OFF' }]).block, true);
  assert.equal(resolveAccessDecision([{ registration_status: 'ACTIVE', access_status: 'ON' }]).block, false);
  assert.equal(resolveAccessDecision([{ registration_status: 'SUSPENDED', access_status: 'OFF' }]).block, false);
  assert.equal(resolveAccessDecision([]).block, false);
  assert.equal(resolveAccessDecision(null).block, false);
});

test('fetchEdgeAccessStatus reports not-configured without network access', async () => {
  const res = await fetchEdgeAccessStatus({
    control: readControlConfig({}),
    hostname: HOST,
    fetchImpl: async () => {
      throw new Error('should not be called');
    },
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'not-configured');
});

test('blocked page escapes the hostname (no HTML injection)', () => {
  const html = renderConnectionRefusedPage('<script>alert(1)</script>');
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.match(html, /&lt;script&gt;/);
});

test('blocked page never renders an empty title', () => {
  const html = renderConnectionRefusedPage('');
  assert.match(html, /<title>this site<\/title>/);
});
