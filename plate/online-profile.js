// Shared profile, enrollment and guest-name protocol from World’s Fastest.
const guestNameCookie = 'wf-guest-name';

export function guestDisplayName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFKC').trim().replace(/ +/g, ' ');
  return /^[\p{L}\p{N}][\p{L}\p{N}_\- ]{0,19}$/u.test(name) ? name : null;
}

export function readGuestName(browser = globalThis) {
  try {
    const prefix = guestNameCookie + '=';
    const pair = browser.document.cookie.split(';').map(item => item.trim()).find(item => item.startsWith(prefix));
    return pair ? guestDisplayName(decodeURIComponent(pair.slice(prefix.length))) : null;
  } catch {
    return null;
  }
}

export function writeGuestName(raw, browser = globalThis) {
  const name = guestDisplayName(raw);
  if (name === null) return false;
  try {
    const protocol = browser.location.protocol;
    if (protocol !== 'https:' && protocol !== 'http:') return false;
    const secure = protocol === 'https:' ? '; Secure' : '';
    browser.document.cookie = guestNameCookie + '=' + encodeURIComponent(name)
      + '; Path=/; Max-Age=31536000; SameSite=Lax' + secure;
    // Some browsers silently discard writes while storage is blocked.
    return readGuestName(browser) === name;
  } catch {
    return false;
  }
}

function isWorldJoinUnavailable(error) {
  if (!error) return false;
  // A real server response takes precedence over the exception class or text.
  if (error.status !== undefined) {
    const status = error.status;
    if (status >= 200 && status < 300 && Number.isInteger(status) && error.code === 'world_static_page') return true;
    return Number.isInteger(status) && (status === 404 || status === 405 || status === 408 || (status >= 500 && status <= 599));
  }
  if (['AbortError', 'TimeoutError', 'NetworkError'].includes(error.name)) return true;
  // Fetch rejects with TypeError for network failures. A programming TypeError
  // in the join path still belongs to the caller's ordinary error handling.
  return error.name === 'TypeError' && /^(?:failed to fetch|fetch failed|load failed|networkerror when attempting to fetch resource)\.?$/i.test(error.message);
}

export function isGraylistedWorldJoin(error) {
  return isWorldJoinUnavailable(error) ||
    (error?.status === 429 && (!error.code || error.code === 'room_full')) ||
    (error?.status === 409 && ['name_in_use', 'profile_busy', 'join_ended'].includes(error.code));
}


const worldProfileToken = /^[a-f0-9]{64}$/;
const worldJoinNonce = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function createWorldProfileClient(browser = globalThis) {
  const recovered = new Map();
  const attempts = new Map();
  const pending = new Map();

  function nonce() {
    if (browser.crypto.randomUUID) return browser.crypto.randomUUID();
    const bytes = browser.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  }

  function read(storage, key) {
    try { return browser[storage].getItem(key); } catch { return null; }
  }

  function write(storage, key, value) {
    try {
      browser[storage].setItem(key, value);
      return browser[storage].getItem(key) === value;
    } catch { return false; }
  }

  function remembered(key) {
    const device = read('localStorage', key);
    if (worldProfileToken.test(device)) return device;
    const tab = read('sessionStorage', key);
    return worldProfileToken.test(tab) ? tab : recovered.get(key);
  }

  function saveProfile(key, token) {
    recovered.set(key, token);
    if (read('localStorage', key) === token || write('localStorage', key, token)) return 'device';
    write('sessionStorage', key, token);
    return 'tab';
  }

  function enrollment(key, name) {
    const stored = read('localStorage', key);
    if (stored) {
      try {
        const record = JSON.parse(stored);
        if (worldJoinNonce.test(record.nonce) && typeof record.name === 'string' &&
            record.name.toLowerCase() === name.toLowerCase()) return record;
      } catch { /* An older or unrecognized record must survive the join. */ }
      return null;
    }
    const record = {name, nonce: nonce()};
    return write('localStorage', key, JSON.stringify(record)) ? record : null;
  }

  async function post(name, profile, nonce, position) {
    const headers = {'Content-Type': 'application/json', 'Idempotency-Key': nonce,
      'X-World-Peers':'1', 'X-World-Pack':'1', 'X-World-Guest-Policy':'provisional'};
    if (profile) headers['X-World-Profile'] = profile;
    if (position) headers['X-World-Admission-Pose'] = JSON.stringify(position);
    // Anchor to the page origin even if an embedding document specifies an external base URL.
    const url = new URL('/world/join', browser.location.origin);
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), 7000);
    try {
      const response = await browser.fetch(url.href, {method:'POST', headers,
        body:JSON.stringify({name}), credentials:'omit', mode:'same-origin', redirect:'error',
        cache:'no-store', referrerPolicy:'no-referrer', signal:timeout.signal});
      if (!response.ok) {
        // A static host may return an HTML error page for a game POST.
        const data = await response.json().catch(() => null);
        const error = new Error(data?.error || 'The game server returned HTTP ' + response.status + '.');
        error.status = response.status;
        error.code = data?.code;
        if (profile === 'new' && error.code === 'join_ended' && worldProfileToken.test(data?.profileToken)) {
          error.recoveredProfile = data.profileToken;
        }
        throw error;
      }
      const body = await response.text();
      let data;
      try { data = JSON.parse(body); }
      catch (error) {
        error.status = response.status;
        if (/^text\/html\b/i.test(response.headers.get('content-type') ?? '') ||
            /^\s*(?:<!doctype\s+html\b|<html\b)/i.test(body)) error.code = 'world_static_page';
        throw error;
      }
      if (!data?.token || !data.frame) throw new Error('The game server returned an incomplete seat.');
      return data;
    } finally { clearTimeout(timer); }
  }

  async function joinWithProfile(key, name, mayEnroll, position) {
    let profile = remembered(key);
    const claim = !profile && mayEnroll ? enrollment(key, name) : null;
    if (claim) { profile = 'new'; name = claim.name; }
    for (let round = 0; ; round++) {
      let attempt = attempts.get(key);
      if (!attempt || attempt.profile !== profile || attempt.name !== name) {
        attempt = {name, profile, nonce:profile === 'new' ? claim.nonce : nonce(), position};
        attempts.set(key, attempt);
      }
      try {
        const joined = await post(name, profile, attempt.nonce, attempt.position);
        attempts.delete(key);
        let profileStatus = 'unavailable';
        if (profile && worldProfileToken.test(joined.profileToken)) {
          if (profile !== 'new' && profile !== joined.profileToken) throw new Error('The game server returned a different profile.');
          profileStatus = saveProfile(key, joined.profileToken);
        } else if (profile === 'new' && read('localStorage', key) === JSON.stringify(claim)) {
          // A pre-profile server accepted an anonymous seat. Do not reuse that seat's nonce.
          try { browser.localStorage.removeItem(key); } catch { /* Storage became unavailable. */ }
        }
        delete joined.profileToken;
        return {...joined, profileStatus};
      } catch (error) {
        if (error.status >= 400 && error.status < 500) attempts.delete(key);
        if (round || error.code !== 'join_ended' || !profile) throw error;
        if (profile === 'new') {
          if (!error.recoveredProfile) throw error;
          profile = error.recoveredProfile;
          saveProfile(key, profile);
        }
        // The old seat expired after a lost response. Resume the profile under a fresh nonce.
      }
    }
  }

  function join(rawName, position) {
    const name = guestDisplayName(rawName);
    if (name === null) {
      const error = new Error('Enter a player name of 1-20 letters, numbers, spaces, underscores, or hyphens.');
      error.status = 400;
      error.code = 'invalid_name';
      return Promise.reject(error);
    }
    const key = 'wf-world-profile-v1:' + name.toLowerCase();
    if (pending.has(key)) return pending.get(key);
    async function start() {
      if (remembered(key)) return joinWithProfile(key, name, false, position);
      let locks;
      try { locks = browser.navigator?.locks; } catch { /* Opaque contexts can deny access. */ }
      if (locks) {
        let entered = false;
        try {
          return await locks.request(key, () => {
            entered = true;
            return joinWithProfile(key, name, true, position);
          });
        } catch (error) { if (entered) throw error; }
      }
      // A browser without shared locking can still resume a saved profile or play anonymously.
      return joinWithProfile(key, name, false, position);
    }
    const result = start().finally(() => pending.delete(key));
    pending.set(key, result);
    return result;
  }

  return {join};
}
