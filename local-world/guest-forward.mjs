import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const session = '/guest/api/hollow-soul/session';
const input = '/guest/api/hollow-soul/input';
const journal = '/guest/api/hollow-soul/journal';
const artwork = new Map([
  ['/guest/plate/story-art/T1_Inspection_Plate.png','image/png'],
  ['/guest/plate/story-art/highfold-door.webp','image/webp']
]);
const nativeCookie = '__Secure-hollow-soul-guest';
const localCookie = 'hollow-soul-guest';
const receipt = /^__Secure-hollow-soul-guest=([a-f0-9]{64});/;
const entryMarker = 'isolated-guest-v1';
const bodyLimit = 2048;

function loopbackOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.origin !== value) {
    throw new Error('The local cabinet requires an exact IPv4 loopback origin.');
  }
  return url;
}

function fail(res, status, message) {
  res.writeHead(status, {'Content-Type':'application/json'}).end(JSON.stringify({error:message}));
}

function seatCookie(header = '') {
  const seats = header.split(';').map(pair => pair.trim()).filter(pair =>
    pair.startsWith(nativeCookie + '=') || pair.startsWith(localCookie + '='));
  if (!seats.length) return '';
  const token = seats[0].slice(seats[0].indexOf('=') + 1);
  if (seats.length !== 1 || !/^[a-f0-9]{64}$/.test(token)) return null;
  return nativeCookie + '=' + token;
}

async function requestBody(req) {
  if (Number(req.headers['content-length']) > bodyLimit) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > bodyLimit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createGuestForwarder({publicOrigin, upstreamOrigin, authorityOrigin = 'https://backupstrats.com',
  recoverAuthority,readJournal}) {
  const title = loopbackOrigin(publicOrigin);
  const upstream = loopbackOrigin(upstreamOrigin);
  const authority = new URL(authorityOrigin);
  if (authority.protocol !== 'https:' || authority.origin !== authorityOrigin || upstream.origin === title.origin) {
    throw new Error('Invalid local cabinet authority configuration.');
  }

  return async function forwardGuest(req, res) {
    const path = req.url.split('?')[0];
    if (!path.startsWith('/guest/')) return false;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Cookie, Origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.headers.host !== title.host) return fail(res, 403, 'Wrong game origin.');
    if (path === '/guest/' && req.method === 'GET') {
      return res.writeHead(302, {Location:'/?open=hollow-soul'}).end();
    }
    const api = path === session || path === input || path === journal;
    const readiness = path === '/guest/' && req.method === 'HEAD';
    if (!api && !readiness && !artwork.has(path)) return fail(res, 404, 'Unknown cabinet route.');
    if (api ? req.method !== 'POST' : !['GET','HEAD'].includes(req.method)) {
      return fail(res, 405, 'Unsupported cabinet method.');
    }
    const origin = req.headers.origin;
    if (req.headers['sec-fetch-site'] === 'cross-site' ||
        ((origin !== undefined || api) && origin !== publicOrigin)) return fail(res, 403, 'Wrong game origin.');
    if (api && req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return fail(res, 415, 'Campaign requests require JSON.');
    }
    const seat = seatCookie(req.headers.cookie);
    if (seat === null) return fail(res, 401, 'Invalid campaign session.');

    try {
      const body = api ? await requestBody(req) : undefined;
      if (body === null) return fail(res, 413, 'Campaign request too large.');
      if(path===journal){
        if(!seat)return fail(res,401,'Open your existing guest journal first.');
        if(!readJournal)return fail(res,404,'Journal export is unavailable on this host.');
        let arg;
        try{arg=JSON.parse(body);}catch{return fail(res,400,'Invalid journal request.');}
        if(!arg || typeof arg!=='object' || Array.isArray(arg) || Object.keys(arg).length)return fail(res,400,'A journal request takes no arguments.');
        const copy=await readJournal(seat.slice(nativeCookie.length+1));
        if(copy.status!==200)return fail(res,copy.status,'The saved guest journal could not be exported.');
        res.writeHead(200,{'Content-Type':'application/json','Content-Disposition':'attachment; filename="kilnreach-journal.json"'});
        return res.end(copy.body);
      }
      const headers = {'Accept-Encoding':'identity', Origin:authority.origin};
      if (seat && (api || readiness)) headers.Cookie = seat;
      if (api) headers['Content-Type'] = 'application/json';
      const target = new URL(path, upstream);
      const send = () => fetch(target, {
        method:req.method, headers, body, redirect:'manual', signal:AbortSignal.timeout(150000)
      });
      let response;
      try { response = await send(); }
      catch (error) {
        // A refusal happened before the host received any bytes. A dropped
        // response after admission or a move belongs to the session's retry.
        if (error.cause?.code !== 'ECONNREFUSED' || !await recoverAuthority?.(error)) throw error;
        response = await send();
      }
      // Older campaign hosts predate the Highfold illustration. The title
      // ships both original plates under its own immutable asset paths.
      if (response.status === 404 && artwork.has(path)) {
        await response.body?.cancel();
        const file = path.slice(path.lastIndexOf('/') + 1);
        const bytes = await readFile(new URL('../plate/hollow-soul-assets/' + file, import.meta.url));
        res.writeHead(200, {'Content-Type':artwork.get(path), 'Content-Length':bytes.length});
        return res.end(req.method === 'HEAD' ? undefined : bytes);
      }
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        return fail(res, 502, 'Unexpected campaign redirect.');
      }
      if (readiness && response.ok && response.headers.get('x-hollow-soul-entry') !== entryMarker) {
        return fail(res, 503, 'The local campaign is unavailable.');
      }
      const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (!readiness && (response.ok ? mime !== (api ? 'application/json' : artwork.get(path)) :
          !['application/json','text/plain'].includes(mime))) {
        await response.body?.cancel();
        return fail(res, response.ok ? 502 : response.status, 'Unexpected campaign response.');
      }
      if (readiness && response.ok) res.setHeader('X-Hollow-Soul-Entry', entryMarker);
      for (const name of ['content-type','retry-after']) {
        const value = response.headers.get(name);
        if (value) res.setHeader(name, value);
      }
      if (!response.headers.has('content-encoding') && response.headers.has('content-length')) {
        res.setHeader('Content-Length', response.headers.get('content-length'));
      }
      if (path === session && response.ok) {
        const issued = response.headers.getSetCookie().find(value => value.startsWith(nativeCookie + '='));
        const token = issued?.match(receipt)?.[1];
        if (!token && (issued || !seat)) {
          await response.body?.cancel();
          res.removeHeader('Content-Length');
          return fail(res, 502, 'Missing campaign session receipt.');
        }
        // A plain HTTP title needs a host-only local cookie. The native host
        // still receives its original credential, scoped to the same journal.
        if (token) res.setHeader('Set-Cookie', localCookie + '=' + token +
          '; Path=/guest/; HttpOnly; SameSite=Strict; Max-Age=31536000');
      }
      res.writeHead(response.status);
      if (response.body) await pipeline(Readable.fromWeb(response.body), res);
      else res.end();
    } catch {
      if (res.headersSent) res.destroy();
      else fail(res, 503, 'The local campaign is unavailable.');
    }
  };
}
