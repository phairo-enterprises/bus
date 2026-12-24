import {studioRoute} from './studio-route.mjs';
import {publicLighting} from './world-lighting.mjs';
// The Pages hostname owns the entrance. The MAX gateway owns game state and
// dispatches to the pack authorities behind its private service bindings.
const publicOrigin = 'https://backupstrats.com';
const protocol = 'world-revive-v1';
const versionPath = '/first-party/v1';
const worldOperation = /^\/(?:api\/)?world\/(?:join|sync|leave)$/;
const reviveOperation = /^\/revive\/(?:(?:round|practice(?:\/[1-8])?)\/)?(?:join|sync|leave)$/;
const forwarded = [
  'Content-Type', 'Origin', 'Sec-Fetch-Site', 'Idempotency-Key', 'X-World-Profile',
  'X-World-Peers', 'X-World-Peer-Cursor', 'X-World-Scope-Yaw', 'X-World-Pack', 'X-World-Pack-Cursor', 'X-Arena-Input'
];
const returned = ['Content-Type', 'Content-Security-Policy', 'X-Content-Type-Options', 'Retry-After',
  'X-Max-Race-Authority'];

function gameError(status, code, error) {
  return Response.json({code, error}, {status, headers: {'Cache-Control': 'no-store'}});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (url.origin !== publicOrigin) return gameError(404, 'not_found', 'Unknown game host.');
    if(path.startsWith('/api/world/level-one/'))return studioRoute(request,env);
    if(path==='/api/world/lighting')return publicLighting(request,env);
    const spectator = path === '/world/spectate';
    const operation = worldOperation.test(path) || reviveOperation.test(path);
    if (!operation && !spectator) return fetch(request);
    const method = operation ? 'POST' : 'GET';
    if (request.method !== method) {
      return new Response(null, {status: 405, headers: {Allow: method, 'Cache-Control':'no-store'}});
    }
    if ((request.headers.has('origin') && request.headers.get('origin') !== publicOrigin)
      || request.headers.get('sec-fetch-site') === 'cross-site') {
      return gameError(403, 'wrong_origin', 'Wrong game origin.');
    }

    const headers = new Headers();
    if (operation) {
      for (const key of forwarded) {
        if (request.headers.has(key)) headers.set(key, request.headers.get(key));
      }
      if (worldOperation.test(path) && path.endsWith('/join') &&
          request.headers.get('X-World-Guest-Policy') === 'provisional') {
        headers.set('X-World-Guest-Policy','provisional');
        const pose = request.headers.get('X-World-Admission-Pose');
        if (pose !== null) headers.set('X-World-Admission-Pose', pose);
      }
      const seat = request.headers.get('authorization');
      if (!path.endsWith('/join') && /^Bearer [\da-f-]{36}$/i.test(seat ?? '')) headers.set('Authorization', seat);
    }

    let upstream;
    try {
      // Older releases cannot process an input sent to this versioned path.
      // Manual redirects also keep the player's seat credential on this host.
      if (!env?.MAX_GAME) return gameError(503, 'game_unavailable', 'The game gateway is unavailable.');
      const gameRequest = new Request(publicOrigin + versionPath + path, {
        method, headers, body: operation ? request.body : undefined,
        redirect: 'manual', cache: 'no-store', duplex: 'half', signal: request.signal
      });
      upstream = await env.MAX_GAME.fetch(gameRequest);
    } catch {
      return gameError(503, 'game_unavailable', 'The game server could not be reached.');
    }
    const type = (upstream.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (upstream.headers.get('X-Max-Game-Protocol') !== protocol ||
      (upstream.status >= 300 && upstream.status < 400) ||
      type !== 'application/json') {
      await upstream.body?.cancel();
      return gameError(503, 'game_unavailable', 'The public game server is unavailable.');
    }
    const responseHeaders = new Headers({'Cache-Control': 'no-store'});
    for (const key of returned) {
      if (upstream.headers.has(key)) responseHeaders.set(key, upstream.headers.get(key));
    }
    return new Response(upstream.body, {
      status: upstream.status, headers: responseHeaders
    });
  }
};
