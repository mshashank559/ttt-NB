/**
 * NetBounce Express origin guard tests (AWS/EC2 + nginx backend) — zero deps.
 * Run with: npm test   (node --test tests/)
 *
 * The guard wraps `server.js`; these tests drive it with fake req/res objects
 * so the real Express app never has to boot (no MongoDB, no listening port).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { createNetBounceOriginGuard } from '../lib/netbounce-origin-guard.js';

const SECRET = 'nb-vercel-crm-gw-9f4c2a8e71b3d605';
const HOST = '15.206.84.122';

const ON_DIRECT = {
  NETBOUNCE_GATEWAY_ENFORCE: 'true',
  NETBOUNCE_GATEWAY_SECRET: SECRET,
  NETBOUNCE_ORIGIN_MODE: 'direct',
  NETBOUNCE_CONTROL_SUPABASE_URL: 'https://brbrhozeoysrnpotwiwh.supabase.co',
  NETBOUNCE_CONTROL_SUPABASE_ANON_KEY: 'sb_publishable_FyGkPmdT7vmo_OkwJjqJow_h_Al8C6a',
};

const ON_CLOUDFLARE = {
  ...ON_DIRECT,
  NETBOUNCE_ORIGIN_MODE: 'cloudflare',
};

/** Fake Express req. */
function makeReq(path = '/api/tasks', headers = {}) {
  return {
    method: 'GET',
    url: path,
    originalUrl: path,
    path,
    secure: false,
    headers: { host: HOST, ...headers },
  };
}

/** Fake Express res that records what the guard wrote. */
function makeRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: null,
    ended: false,
    setHeader(key, value) {
      headers[String(key).toLowerCase()] = value;
    },
    end(body) {
      this.ended = true;
      this.body = body === undefined ? null : body;
    },
  };
}

/** Runs the guard and reports whether it called next(). */
async function run(env, req, options = {}) {
  const guard = createNetBounceOriginGuard({ env, ...options });
  const res = makeRes();
  let nextCalled = false;
  await guard(req, res, () => {
    nextCalled = true;
  });
  return { nextCalled, res };
}

function fakeControl(rows, capture = null) {
  return async (url, init) => {
    if (capture) {
      capture.url = url;
      capture.init = init;
    }
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

// ---------------------------------------------------------------------------
// Feature gate — live production safety
// ---------------------------------------------------------------------------
test('guard is a no-op when NETBOUNCE_GATEWAY_ENFORCE is not "true"', async () => {
  for (const env of [{}, { NETBOUNCE_GATEWAY_ENFORCE: 'false' }, { NETBOUNCE_GATEWAY_ENFORCE: '1' }]) {
    let fetched = false;
    const { nextCalled, res } = await run(env, makeReq('/api/tasks'), {
      fetchImpl: async () => {
        fetched = true;
        return new Response('[]', { status: 200 });
      },
    });
    assert.equal(nextCalled, true, 'request must reach the live route');
    assert.equal(res.ended, false, 'guard must not write a response');
    assert.equal(fetched, false, 'Control Center must not be called while OFF');
  }
});

test('guard OFF still passes probe and secret-bearing requests untouched', async () => {
  const { nextCalled } = await run({}, makeReq('/', {
    'x-edge-gate-probe': '1',
    'x-netbounce-gateway-secret': 'anything',
  }));
  assert.equal(nextCalled, true);
});

// ---------------------------------------------------------------------------
// Cloudflare-fronted origin (default AWS mode)
// ---------------------------------------------------------------------------
test('cloudflare mode is the default and rejects visitors without the secret', async () => {
  const { nextCalled, res } = await run(ON_CLOUDFLARE, makeReq('/api/tasks'));
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body, 'Forbidden');
});

test('cloudflare mode passes when Cloudflare injects the correct secret', async () => {
  const { nextCalled, res } = await run(
    ON_CLOUDFLARE,
    makeReq('/api/tasks', { 'x-netbounce-gateway-secret': SECRET }),
  );
  assert.equal(nextCalled, true);
  assert.equal(res.ended, false);
});

test('cloudflare mode rejects a wrong secret without leaking anything', async () => {
  const { nextCalled, res } = await run(
    ON_CLOUDFLARE,
    makeReq('/api/tasks', { 'x-netbounce-gateway-secret': `${SECRET}x` }),
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.doesNotMatch(String(res.body), /netbounce|gateway|secret/i);
});

test('cloudflare mode answers 200-399 on the health check path only when authenticated', async () => {
  const env = { ...ON_CLOUDFLARE, NETBOUNCE_HEALTHCHECK_PATH: '/api/health' };

  const authorized = await run(env, makeReq('/api/health', { 'x-netbounce-gateway-secret': SECRET }));
  assert.equal(authorized.nextCalled, true, 'authenticated health check must reach the app');
  assert.equal(authorized.res.statusCode, 200);

  const anonymous = await run(env, makeReq('/api/health'));
  assert.equal(anonymous.nextCalled, false);
  assert.equal(anonymous.res.statusCode, 403, 'unauthenticated health check must not see the app');
});

test('cloudflare mode does not require the secret from an already-authorized probe', async () => {
  const capture = {};
  const { res } = await run(
    ON_CLOUDFLARE,
    makeReq('/', { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': SECRET }),
    { fetchImpl: fakeControl([], capture) },
  );
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['x-edge-gate-status'], 'ready');
});

// ---------------------------------------------------------------------------
// Direct mode (Control Center ON/OFF per hostname)
// ---------------------------------------------------------------------------
test('direct mode blocks an ACTIVE + OFF hostname with a neutral 503 page', async () => {
  const capture = {};
  const { nextCalled, res } = await run(ON_DIRECT, makeReq('/api/tasks'), {
    fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'OFF' }], capture),
  });

  assert.equal(nextCalled, false, 'blocked request must not reach the app');
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(
    res.headers['cache-control'],
    'no-store, no-cache, must-revalidate, max-age=0',
  );

  // RPC contract — hostname must be the public host, not an internal one.
  assert.equal(capture.url, 'https://brbrhozeoysrnpotwiwh.supabase.co/rest/v1/rpc/get_edge_access_status');
  assert.deepEqual(JSON.parse(capture.init.body), { target_hostname: HOST });
  assert.equal(capture.init.cache, 'no-store');

  const html = String(res.body);
  assert.match(html, /This site can\u2019t be reached/);
  assert.match(html, /ERR_CONNECTION_REFUSED/);
  assert.doesNotMatch(html.toLowerCase(), /netbounce/);
});

test('direct mode uses the forwarded public host behind nginx', async () => {
  const capture = {};
  await run(
    ON_DIRECT,
    makeReq('/api/tasks', { host: '127.0.0.1', 'x-forwarded-host': 'app.example.com', 'x-forwarded-proto': 'https' }),
    { fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'ON' }], capture) },
  );
  assert.deepEqual(JSON.parse(capture.init.body), { target_hostname: 'app.example.com' });
});

test('direct mode lets ACTIVE + ON and unregistered hosts through', async () => {
  const on = await run(ON_DIRECT, makeReq('/api/tasks'), {
    fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'ON' }]),
  });
  assert.equal(on.nextCalled, true);

  for (const rows of [[], null]) {
    const unregistered = await run(ON_DIRECT, makeReq('/api/tasks'), { fetchImpl: fakeControl(rows) });
    assert.equal(unregistered.nextCalled, true, `rows=${JSON.stringify(rows)} must pass`);
  }
});

test('direct mode never asks normal visitors for the origin secret', async () => {
  const req = makeReq('/api/tasks'); // no x-netbounce-gateway-secret at all
  const { nextCalled } = await run(ON_DIRECT, req, {
    fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'ON' }]),
  });
  assert.equal(nextCalled, true);
});

test('direct mode fails OPEN when the Control Center is down, slow or misconfigured', async () => {
  const httpError = await run(ON_DIRECT, makeReq('/api/tasks'), {
    fetchImpl: async () => new Response('boom', { status: 500 }),
  });
  assert.equal(httpError.nextCalled, true);

  const networkError = await run(ON_DIRECT, makeReq('/api/tasks'), {
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(networkError.nextCalled, true);

  const hanging = await run(ON_DIRECT, makeReq('/api/tasks'), {
    timeoutMs: 25,
    fetchImpl: () => new Promise(() => {}),
  });
  assert.equal(hanging.nextCalled, true);

  const unconfigured = await run(
    { NETBOUNCE_GATEWAY_ENFORCE: 'true', NETBOUNCE_ORIGIN_MODE: 'direct' },
    makeReq('/api/tasks'),
  );
  assert.equal(unconfigured.nextCalled, true);
});

test('guard fails open if its own internals throw', async () => {
  const guard = createNetBounceOriginGuard({
    env: ON_DIRECT,
    fetchImpl: fakeControl([{ registration_status: 'ACTIVE', access_status: 'OFF' }]),
  });
  // A req shape the guard cannot build a URL from must not break the site.
  const brokenReq = {
    get headers() {
      throw new Error('headers exploded');
    },
  };
  let nextCalled = false;
  await guard(brokenReq, makeRes(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test('probe reports unconfigured when Control Center env vars are missing', async () => {
  const env = { NETBOUNCE_GATEWAY_ENFORCE: 'true', NETBOUNCE_GATEWAY_SECRET: SECRET, NETBOUNCE_ORIGIN_MODE: 'direct' };
  const { res } = await run(env, makeReq('/', { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': SECRET }));
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['x-edge-gate-status'], 'unconfigured');
});
