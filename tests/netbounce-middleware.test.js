/**
 * Vercel Edge middleware wiring tests (middleware.ts).
 *
 * The middleware reads `process.env` at module load, so each scenario
 * re-imports it with a cache-busting query string after setting the env.
 *
 * Node cannot import a `.ts` file natively, so the file is transpiled once
 * with esbuild (already installed as part of Vite — no new dependency) into
 * a temporary `.mjs` module. If esbuild is unavailable the behavioural tests
 * are skipped; the same logic stays fully covered by
 * tests/netbounce-edge-core.test.js.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MIDDLEWARE_PATH = new URL('../middleware.ts', import.meta.url);
const SECRET = 'nb-vercel-crm-gw-9f4c2a8e71b3d605';
const HOST = 'tech-team-tracker.vercel.app';

const CONTROL_ENV = {
  NETBOUNCE_GATEWAY_ENFORCE: 'true',
  NETBOUNCE_GATEWAY_SECRET: SECRET,
  NETBOUNCE_CONTROL_SUPABASE_URL: 'https://brbrhozeoysrnpotwiwh.supabase.co',
  NETBOUNCE_CONTROL_SUPABASE_ANON_KEY: 'sb_publishable_FyGkPmdT7vmo_OkwJjqJow_h_Al8C6a',
};

// ---------------------------------------------------------------------------
// Build the middleware once into a temp .mjs module.
// ---------------------------------------------------------------------------
let tmpDir = null;
let builtUrl = null;
let buildError = null;

try {
  const esbuild = await import('esbuild');
  tmpDir = mkdtempSync(path.join(tmpdir(), 'nb-middleware-'));
  const outfile = path.join(tmpDir, 'middleware.mjs');
  esbuild.buildSync({
    entryPoints: [MIDDLEWARE_PATH.pathname.replace(/^\/([A-Za-z]:)/, '$1')],
    outfile,
    format: 'esm',
    bundle: true,
    platform: 'neutral',
    target: 'es2022',
    logLevel: 'silent',
  });
  builtUrl = pathToFileURL(outfile).href;
} catch (err) {
  buildError = err && err.message ? err.message : String(err);
}

test.after(() => {
  if (tmpDir) {
    try {
      rmSync(tmpDir, { recursive: true, force: true });
    } catch (_e) { /* ignore */ }
  }
});

/** Imports a middleware instance and applies env for the whole callback. */
async function withEnv(env, fn) {
  const saved = {};
  for (const key of Object.keys(env)) {
    saved[key] = process.env[key];
    process.env[key] = env[key];
  }
  try {
    const mod = await import(`${builtUrl}?v=${Date.now()}${Math.random()}`);
    return await fn(mod.default);
  } finally {
    for (const key of Object.keys(env)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

const maybe = (name, fn) =>
  test(name, { skip: builtUrl ? false : `esbuild unavailable: ${buildError}` }, fn);

// ---------------------------------------------------------------------------
// Source-level guarantees (always run)
// ---------------------------------------------------------------------------
test('middleware.ts covers every route: no config.matcher exclusions', () => {
  const source = readFileSync(MIDDLEWARE_PATH, 'utf8');
  assert.doesNotMatch(source, /export\s+const\s+config\s*=/, 'a matcher export would create uncovered routes');
  assert.doesNotMatch(source, /matcher\s*:/, 'matcher patterns would let paths bypass the guard');
});

test('middleware.ts runs in "direct" mode and keeps the deploy pass-through', () => {
  const source = readFileSync(MIDDLEWARE_PATH, 'utf8');
  assert.match(source, /mode:\s*'direct'/, 'Vercel middleware must use direct mode');
  assert.match(source, /x-middleware-next/, 'non-Next.js projects must continue via x-middleware-next');
  assert.match(source, /catch\s*\(/, 'a thrown guard must fail open');
});

// ---------------------------------------------------------------------------
// Gate OFF — live production must be untouched
// ---------------------------------------------------------------------------
maybe('gate OFF continues every route with x-middleware-next: 1', async () => {
  await withEnv({}, async (mw) => {
    for (const route of ['/', '/dashboard', '/candidate-saga?id=1', '/api/tasks']) {
      const res = await mw(new Request(`https://${HOST}${route}`));
      assert.equal(res.headers.get('x-middleware-next'), '1', `${route} must continue`);
    }
  });
});

maybe('gate OFF ignores probe and secret headers', async () => {
  await withEnv({}, async (mw) => {
    const res = await mw(
      new Request(`https://${HOST}/`, {
        headers: { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': SECRET },
      }),
    );
    assert.equal(res.headers.get('x-middleware-next'), '1');
  });
});

// ---------------------------------------------------------------------------
// Gate ON — probe
// ---------------------------------------------------------------------------
maybe('gate ON answers a valid probe with 204 ready', async () => {
  await withEnv(CONTROL_ENV, async (mw) => {
    const res = await mw(
      new Request(`https://${HOST}/`, {
        headers: { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': SECRET },
      }),
    );
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('x-edge-gate-status'), 'ready');
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });
});

maybe('gate ON returns a neutral 403 for a wrong probe secret', async () => {
  await withEnv(CONTROL_ENV, async (mw) => {
    const res = await mw(
      new Request(`https://${HOST}/`, {
        headers: { 'x-edge-gate-probe': '1', 'x-netbounce-gateway-secret': 'wrong' },
      }),
    );
    assert.equal(res.status, 403);
    const body = await res.text();
    assert.equal(body, 'Forbidden');
    assert.doesNotMatch(body.toLowerCase(), /netbounce/);
  });
});

// ---------------------------------------------------------------------------
// Gate ON — normal visitors
// ---------------------------------------------------------------------------
maybe('gate ON fails OPEN when Control Center env is missing (setup window)', async () => {
  await withEnv({ NETBOUNCE_GATEWAY_ENFORCE: 'true', NETBOUNCE_GATEWAY_SECRET: SECRET }, async (mw) => {
    const res = await mw(new Request(`https://${HOST}/dashboard`));
    assert.equal(res.headers.get('x-middleware-next'), '1');
  });
});
