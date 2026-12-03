/**
 * NetBounce Control Center — gateway core (shared, dependency-free).
 *
 * Runs in BOTH the Vercel Edge runtime and plain Node (Express origin guard),
 * so it must only use Web-standard APIs (Request/Response/URL/fetch/setTimeout).
 *
 * Safety contract:
 *   - Nothing is enforced unless NETBOUNCE_GATEWAY_ENFORCE === "true".
 *   - Any failure while talking to the Control Center fails OPEN (requests pass),
 *     so a Control Center outage can never take a live site down.
 *   - The 503 page contains ZERO product branding.
 */

export const ENV_ENFORCE = 'NETBOUNCE_GATEWAY_ENFORCE';
export const ENV_SECRET = 'NETBOUNCE_GATEWAY_SECRET';
export const ENV_CONTROL_URL = 'NETBOUNCE_CONTROL_SUPABASE_URL';
export const ENV_CONTROL_ANON = 'NETBOUNCE_CONTROL_SUPABASE_ANON_KEY';
export const ENV_ORIGIN_MODE = 'NETBOUNCE_ORIGIN_MODE';
export const ENV_HEALTH_PATH = 'NETBOUNCE_HEALTHCHECK_PATH';

export const HEADER_PROBE = 'x-edge-gate-probe';
export const HEADER_PROBE_STATUS = 'x-edge-gate-status';
export const HEADER_SECRET = 'x-netbounce-gateway-secret';
export const HEADER_NEXT = 'x-middleware-next';

export const RPC_PATH = '/rest/v1/rpc/get_edge_access_status';
export const DEFAULT_TIMEOUT_MS = 3000;
export const DEFAULT_HEALTH_PATH = '/api/health';

/** Enforcement switch. Anything other than the literal string "true" disables the guard. */
export function isEnforcing(env) {
  const raw = env ? env[ENV_ENFORCE] : undefined;
  return String(raw == null ? '' : raw).trim().toLowerCase() === 'true';
}

/** Origin mode used by the AWS/Express guard: "cloudflare" (default) or "direct". */
export function readOriginMode(env) {
  const raw = String((env && env[ENV_ORIGIN_MODE]) || 'cloudflare').trim().toLowerCase();
  return raw === 'direct' ? 'direct' : 'cloudflare';
}

function toBytes(value) {
  const str = String(value == null ? '' : value);
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(str);
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

/**
 * Constant-time string comparison (length-normalised, no early exit).
 * JS cannot guarantee true constant time, but this removes the timing signal
 * that a plain `===` or `String.prototype.startsWith` would leak.
 */
export function timingSafeEqual(a, b) {
  const left = toBytes(a);
  const right = toBytes(b);
  let diff = left.length ^ right.length;
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) {
    const x = i < left.length ? left[i] : 0;
    const y = i < right.length ? right[i] : 0;
    diff |= x ^ y;
  }
  return diff === 0;
}

/** A missing/empty expected secret must never authorise anything. */
export function secretMatches(provided, expected) {
  if (!expected || !provided) return false;
  return timingSafeEqual(provided, expected);
}

/** Reads + validates the Control Center Supabase coordinates. */
export function readControlConfig(env) {
  const url = String((env && env[ENV_CONTROL_URL]) || '').trim().replace(/\/+$/, '');
  const anonKey = String((env && env[ENV_CONTROL_ANON]) || '').trim();
  const ready = /^https?:\/\/\S+$/i.test(url) && anonKey.length > 0;
  return { url, anonKey, ready };
}

/**
 * Calls the Control Center RPC that reports whether this hostname is registered
 * and whether access is currently ON or OFF. Never throws.
 */
export async function fetchEdgeAccessStatus({ control, hostname, fetchImpl, timeoutMs }) {
  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : (typeof fetch === 'function' ? fetch : null);
  if (!control || !control.ready) return { ok: false, rows: null, reason: 'not-configured' };
  if (!hostname) return { ok: false, rows: null, reason: 'no-hostname' };
  if (!doFetch) return { ok: false, rows: null, reason: 'no-fetch' };

  const budget = Number.isFinite(timeoutMs) && timeoutMs > 0 ? Number(timeoutMs) : DEFAULT_TIMEOUT_MS;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer = null;

  const timeoutPromise = new Promise((_resolve, reject) => {
    if (typeof setTimeout !== 'function') return;
    timer = setTimeout(() => {
      try {
        if (controller) controller.abort();
      } catch (_e) { /* ignore */ }
      reject(new Error('control-center-timeout'));
    }, budget);
  });

  try {
    const requestPromise = doFetch(`${control.url}${RPC_PATH}`, {
      method: 'POST',
      headers: {
        apikey: control.anonKey,
        Authorization: `Bearer ${control.anonKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ target_hostname: hostname }),
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });

    const res = await Promise.race([requestPromise, timeoutPromise]);
    if (!res || !res.ok) {
      return { ok: false, rows: null, reason: `http-${(res && res.status) || 0}` };
    }
    let payload = null;
    try {
      payload = await res.json();
    } catch (_e) {
      payload = null;
    }
    const rows = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.rows) ? payload.rows : null);
    return { ok: rows !== null, rows, reason: rows === null ? 'bad-payload' : 'ok' };
  } catch (_err) {
    return { ok: false, rows: null, reason: 'fetch-error' };
  } finally {
    if (timer && typeof clearTimeout === 'function') clearTimeout(timer);
  }
}

/**
 * Blocks ONLY when the hostname is registered AND access is explicitly OFF.
 * Everything else (unknown host, pending registration, ON, malformed row) passes.
 */
export function resolveAccessDecision(rows) {
  const row = Array.isArray(rows) && rows.length > 0 ? rows[0] || {} : null;
  if (!row) return { block: false, registrationStatus: null, accessStatus: null };
  const registrationStatus = String(row.registration_status || '').trim().toUpperCase();
  const accessStatus = String(row.access_status || '').trim().toUpperCase();
  return {
    block: registrationStatus === 'ACTIVE' && accessStatus === 'OFF',
    registrationStatus: registrationStatus || null,
    accessStatus: accessStatus || null,
  };
}

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const NEUTRAL_DOC_ICON = [
  '<svg width="74" height="74" viewBox="0 0 74 74" aria-hidden="true">',
  '<path d="M18 6h24l14 14v42a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6z" fill="#e8eaed"/>',
  '<path d="M42 6l14 14H42z" fill="#c9ccd1"/>',
  '<path d="M20 40h34M20 50h26" stroke="#b8bcc2" stroke-width="4" stroke-linecap="round"/>',
  '<circle cx="30" cy="30" r="15" fill="none" stroke="#b8bcc2" stroke-width="5"/>',
  '<path d="M20 40L41 19" stroke="#b8bcc2" stroke-width="5" stroke-linecap="round"/>',
  '</svg>',
].join('');

/**
 * Chromium-style "connection refused" page. No product branding in HTML,
 * CSS, class names, ids or copy.
 */
export function renderConnectionRefusedPage(hostname) {
  const host = escapeHtml(String(hostname == null ? '' : hostname).trim() || 'this site');
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    `<title>${host}</title>`,
    '<style>',
    'html,body{margin:0;padding:0;background:#fff;color:#202124;}',
    'body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Ubuntu,Cantarell,"Helvetica Neue",Arial,sans-serif;',
    'font-size:14px;line-height:1.6;-webkit-font-smoothing:antialiased;}',
    '.page{max-width:640px;margin:0 auto;padding:72px 24px 96px;}',
    '.icon{margin-bottom:20px;}',
    'h1{font-size:22px;line-height:1.3;font-weight:400;margin:0 0 12px;color:#202124;}',
    '.sub{margin:0 0 24px;color:#5f6368;}',
    '.sub strong{color:#202124;font-weight:400;}',
    '.try{font-weight:400;margin:0 0 6px;color:#5f6368;}',
    'ul{margin:0 0 24px;padding-left:20px;color:#5f6368;}',
    'li{margin:2px 0;}',
    '.code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;color:#5f6368;margin:0 0 24px;}',
    '.actions{display:flex;gap:10px;flex-wrap:wrap;}',
    'button{font:inherit;font-size:13px;padding:7px 16px;border-radius:4px;cursor:pointer;',
    'border:1px solid #dadce0;background:#fff;color:#1a73e8;}',
    'button:hover{background:#f6fafe;border-color:#c6dafc;}',
    'button:focus-visible{outline:2px solid #1a73e8;outline-offset:2px;}',
    '#panel{margin-top:24px;padding-top:16px;border-top:1px solid #e8eaed;color:#5f6368;font-size:13px;}',
    '#panel p{margin:0 0 8px;}',
    '</style>',
    '</head>',
    '<body>',
    '<main class="page">',
    `<div class="icon">${NEUTRAL_DOC_ICON}</div>`,
    '<h1>This site can\u2019t be reached</h1>',
    `<p class="sub"><strong>${host}</strong> refused to connect.</p>`,
    '<div>',
    '<p class="try">Try:</p>',
    '<ul>',
    '<li>Checking the connection</li>',
    '<li>Checking the proxy and the firewall</li>',
    '</ul>',
    '</div>',
    '<p class="code">ERR_CONNECTION_REFUSED</p>',
    '<div class="actions">',
    '<button type="button" id="details">Details</button>',
    '<button type="button" id="reload">Reload</button>',
    '</div>',
    '<section id="panel" hidden>',
    '<p>Check your network connection, firewall, proxy and DNS settings, then try again.</p>',
    '<p>ERR_CONNECTION_REFUSED</p>',
    '</section>',
    '</main>',
    '<script>',
    '(function(){',
    'var d=document.getElementById("details"),r=document.getElementById("reload"),p=document.getElementById("panel");',
    'if(r){r.addEventListener("click",function(){location.reload();});}',
    'if(d&&p){d.addEventListener("click",function(){p.hidden=!p.hidden;d.textContent=p.hidden?"Details":"Hide details";});}',
    '})();',
    '</script>',
    '</body>',
    '</html>',
  ].join('\n');
}

export function noStoreHtml() {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  };
}

function response(body, init) {
  return new Response(body, init);
}

/** Neutral 403 — no hints about the guard, its owner or its configuration. */
export function forbiddenResponse() {
  return response('Forbidden', {
    status: 403,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** Probe answer: gateway is enforcing AND has Control Center credentials. */
export function readyResponse() {
  return response(null, {
    status: 204,
    headers: { [HEADER_PROBE_STATUS]: 'ready', 'Cache-Control': 'no-store' },
  });
}

/** Probe answer when the gateway is enforcing but Control Center env vars are missing. */
export function unconfiguredResponse() {
  return response(null, {
    status: 503,
    headers: { [HEADER_PROBE_STATUS]: 'unconfigured', 'Cache-Control': 'no-store' },
  });
}

/** Visitor blocked because the Control Center shows access OFF for this hostname. */
export function connectionRefusedResponse(hostname) {
  return response(renderConnectionRefusedPage(hostname), {
    status: 503,
    headers: noStoreHtml(),
  });
}

function getHeader(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') return headers.get(name) || '';
  return '';
}

/**
 * Single entry point for every runtime.
 *
 * @param {Request} request  Standard Request (Edge) or a constructed one (Express).
 * @param {object} env       Process env (or any plain object in tests).
 * @param {object} [options] { mode: "direct"|"cloudflare", fetchImpl, timeoutMs, healthPath, pathname }
 * @returns {Promise<{action: "pass"} | {action: "respond", response: Response, reason: string}>}
 */
export async function handleGatewayRequest(request, env, options) {
  const opts = options || {};
  if (!isEnforcing(env)) return { action: 'pass', reason: 'enforce-off' };

  const url = new URL(request.url);
  const hostname = url.hostname;
  const mode = opts.mode === 'cloudflare' ? 'cloudflare' : (opts.mode === 'direct' ? 'direct' : readOriginMode(env));
  const pathname = opts.pathname || url.pathname || '/';
  const healthPath = opts.healthPath || String((env && env[ENV_HEALTH_PATH]) || DEFAULT_HEALTH_PATH);
  const control = readControlConfig(env);
  const expectedSecret = String((env && env[ENV_SECRET]) || '');
  const providedSecret = getHeader(request.headers, HEADER_SECRET);
  const isProbe = getHeader(request.headers, HEADER_PROBE) === '1';

  // ---- Authenticated Control Center probe (both modes) -------------------
  if (isProbe) {
    if (!secretMatches(providedSecret, expectedSecret)) {
      return { action: 'respond', response: forbiddenResponse(), reason: 'probe-secret-mismatch' };
    }
    if (!control.ready) {
      return { action: 'respond', response: unconfiguredResponse(), reason: 'probe-unconfigured' };
    }
    return { action: 'respond', response: readyResponse(), reason: 'probe-ready' };
  }

  // ---- Cloudflare-fronted origin: every request must carry the secret ----
  if (mode === 'cloudflare') {
    if (!secretMatches(providedSecret, expectedSecret)) {
      return { action: 'respond', response: forbiddenResponse(), reason: 'origin-secret-missing' };
    }
    // Authenticated traffic (incl. the health check path) proceeds normally.
    return { action: 'pass', reason: pathname === healthPath ? 'origin-health-authorized' : 'origin-authorized' };
  }

  // ---- Direct mode: live ON/OFF lookup, secret NOT required for visitors -
  if (!control.ready) return { action: 'pass', reason: 'control-not-configured' };

  const status = await fetchEdgeAccessStatus({
    control,
    hostname,
    fetchImpl: opts.fetchImpl,
    timeoutMs: opts.timeoutMs,
  });
  if (!status.ok) return { action: 'pass', reason: `control-${status.reason}` };

  const decision = resolveAccessDecision(status.rows);
  if (decision.block) {
    return { action: 'respond', response: connectionRefusedResponse(hostname), reason: 'access-off' };
  }
  return { action: 'pass', reason: 'access-on-or-unregistered' };
}
