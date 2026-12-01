// The native guest adapter owns admission, private saves, and the readiness marker.
// This Worker owns only the public /guest/ mount.
const publicOrigin = 'https://backupstrats.com';
const mount = '/guest/';
const marker = 'isolated-guest-v1';
const requestHeaders = [
  'Accept', 'Accept-Language', 'Content-Type', 'Range', 'If-Range', 'If-None-Match',
  'If-Modified-Since', 'Origin', 'Sec-Fetch-Site', 'Upgrade', 'Sec-WebSocket-Protocol'
];

function fail(status, message) {
  return new Response(message, {status, headers: {'Cache-Control': 'no-store'}});
}

function withinMount(path) {
  return path.startsWith(mount) && !/%(?:2f|5c|25|2e)/i.test(path);
}

function configuredOrigin(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname !== 'backupstrats.com' &&
        url.hostname !== 'www.backupstrats.com' && !url.username &&
        !url.password && url.pathname === '/' && !url.search && !url.hash) return url;
  } catch { /* Deployment has no valid origin. */ }
  return null;
}

function responseHeaders(upstream, cookieName) {
  const headers = new Headers(upstream.headers);
  headers.delete('Set-Cookie');
  headers.delete('Clear-Site-Data');
  headers.delete('Service-Worker-Allowed');
  headers.set('Cache-Control', 'private, no-store');
  const cookies = typeof upstream.headers.getSetCookie === 'function'
    ? upstream.headers.getSetCookie() : upstream.headers.getAll('Set-Cookie');
  for (const cookie of cookies) {
    const parts = cookie.split(';');
    if (parts[0].slice(0, parts[0].indexOf('=')).trim() !== cookieName) continue;
    // Re-issue the adapter's own cookie on the browser's first-party host.
    const attributes = parts.slice(1).filter(value => !/^\s*(domain|path)\s*=/i.test(value));
    // Admission happens on a nested API path. Resume from any guest page.
    attributes.push(' Path=' + (cookieName.startsWith('__Host-') ? '/' : mount));
    if (!attributes.some(value => value.trim().toLowerCase() === 'secure')) attributes.push(' Secure');
    headers.append('Set-Cookie', [parts[0], ...attributes].join(';'));
  }
  return headers;
}

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (incoming.origin !== publicOrigin || !withinMount(incoming.pathname)) return fail(404, 'Unknown guest route.');
    const read = request.method === 'GET' || request.method === 'HEAD';
    const socket = request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
    if (!read || socket) {
      const source = request.headers.get('Origin');
      if ((source && source !== publicOrigin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
        return fail(403, 'Wrong game origin.');
      }
    }
    const target = configuredOrigin(env.HOLLOW_SOUL_ORIGIN);
    const cookieName = env.HOLLOW_SOUL_COOKIE;
    if (!target || typeof cookieName !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(cookieName)) {
      return fail(503, 'Hollow Soul guest host is not configured.');
    }
    target.pathname = incoming.pathname;
    target.search = incoming.search;
    const headers = new Headers();
    for (const name of requestHeaders) {
      if (request.headers.has(name)) headers.set(name, request.headers.get(name));
    }
    const cookies = (request.headers.get('Cookie') || '').split(';').map(value => value.trim())
      .filter(value => value.startsWith(cookieName + '='));
    if (cookies.length) headers.set('Cookie', cookies.join('; '));
    let upstream;
    try {
      upstream = await fetch(new Request(target, {
        method: request.method, headers, body: read ? undefined : request.body,
        redirect: 'manual', signal: request.signal, duplex: 'half'
      }), {cache: 'no-store'});
    } catch { return fail(503, 'Hollow Soul guest host could not be reached.'); }
    if (incoming.pathname === mount && request.method === 'HEAD' &&
        (upstream.status !== 200 || upstream.headers.get('X-Hollow-Soul-Entry') !== marker)) {
      await upstream.body?.cancel();
      return fail(503, 'Hollow Soul guest host is not ready.');
    }
    const outgoing = responseHeaders(upstream, cookieName);
    if (outgoing.has('Location')) {
      let redirect;
      try { redirect = new URL(outgoing.get('Location'), target); } catch { /* Invalid destination. */ }
      if (!redirect || ![target.origin, publicOrigin].includes(redirect.origin) || !withinMount(redirect.pathname)) {
        await upstream.body?.cancel();
        return fail(502, 'Guest redirect left the public game route.');
      }
      outgoing.set('Location', publicOrigin + redirect.pathname + redirect.search + redirect.hash);
    }
    if (upstream.webSocket) {
      return new Response(null, {status: 101, headers: outgoing, webSocket: upstream.webSocket});
    }
    return new Response(request.method === 'HEAD' ? null : upstream.body, {status: upstream.status, headers: outgoing});
  }
};
