/**
 * Vercel Edge Middleware — Direct mode origin guard.
 *
 * Coverage: every route ("/" and all subpaths). There is deliberately NO
 * `config.matcher`, so nothing can slip past the guard.
 *
 * Default posture: OFF. Unless NETBOUNCE_GATEWAY_ENFORCE === "true" this
 * middleware returns immediately with `x-middleware-next: 1`, which tells
 * Vercel to serve the request exactly as it does today.
 *
 * When ON:
 *   - `x-edge-gate-probe: 1` + valid `x-netbounce-gateway-secret`
 *       -> 204 + `x-edge-gate-status: ready`
 *   - normal visitors are looked up through the Control Center RPC;
 *     registered + access OFF -> neutral 503 "can't be reached" page.
 */

import { handleGatewayRequest, HEADER_NEXT } from './lib/netbounce-edge-core.js';

const env = typeof process !== 'undefined' && process.env ? process.env : {};

function nextRequest() {
  // Non-Next.js project (Vite SPA): this header continues to the static asset.
  return new Response(null, { headers: { [HEADER_NEXT]: '1' } });
}

export default async function middleware(request: Request): Promise<Response> {
  try {
    const result = await handleGatewayRequest(request, env, {
      mode: 'direct',
      healthPath: '/api/health',
    });
    if (result && result.action === 'respond' && result.response) {
      return result.response;
    }
    return nextRequest();
  } catch (_err) {
    // Fail open: a guard problem must never take the live site down.
    return nextRequest();
  }
}
