/**
 * Express origin guard for the AWS/EC2 + nginx backend (`server.js`).
 *
 * Default posture: OFF. Unless NETBOUNCE_GATEWAY_ENFORCE === "true" the
 * middleware calls `next()` immediately, so live traffic is untouched.
 *
 * NETBOUNCE_ORIGIN_MODE:
 *   "cloudflare" (default) -> every request must carry a valid
 *                             `x-netbounce-gateway-secret` (the Cloudflare
 *                             edge injects it); health check path answers
 *                             200-399 when the secret matches.
 *   "direct"               -> no secret required for visitors; the Control
 *                             Center RPC decides ON/OFF per hostname.
 */

import { handleGatewayRequest, isEnforcing, readOriginMode } from './netbounce-edge-core.js';

function toAbsoluteUrl(req) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto || (req.secure ? 'https' : 'http');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  const path = req.originalUrl || req.url || '/';
  return `${proto}://${host}${path.startsWith('/') ? path : `/${path}`}`;
}

function toRequest(req) {
  const headers = new Headers();
  Object.entries(req.headers || {}).forEach(([key, value]) => {
    if (value == null) return;
    if (Array.isArray(value)) headers.set(key, value.join(', '));
    else headers.set(key, String(value));
  });
  return new Request(toAbsoluteUrl(req), { method: req.method || 'GET', headers });
}

async function writeResponse(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  if (response.status === 204 || response.status === 304) {
    res.end();
    return;
  }
  const body = await response.text();
  res.end(body);
}

/**
 * @param {object} [options] { mode, env, fetchImpl, timeoutMs, healthPath }
 * @returns {import('express').RequestHandler}
 */
export function createNetBounceOriginGuard(options) {
  const opts = options || {};
  const env = opts.env || (typeof process !== 'undefined' ? process.env : {});

  return async function netbounceOriginGuard(req, res, next) {
    try {
      if (!isEnforcing(env)) return next();

      const result = await handleGatewayRequest(toRequest(req), env, {
        mode: opts.mode || readOriginMode(env),
        fetchImpl: opts.fetchImpl,
        timeoutMs: opts.timeoutMs,
        healthPath: opts.healthPath || '/api/health',
        pathname: req.path,
      });

      if (result && result.action === 'respond' && result.response) {
        return writeResponse(res, result.response);
      }
      return next();
    } catch (_err) {
      // Fail open — a guard fault must never take production down.
      return next();
    }
  };
}

export default createNetBounceOriginGuard;
