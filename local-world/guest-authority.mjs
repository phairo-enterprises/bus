import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstat, readFile, realpath} from 'node:fs/promises';
import {homedir} from 'node:os';
import {Worker} from 'node:worker_threads';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const marker = 'isolated-guest-v1';
const plateBytes = 210066;
const plateDigest = '5aed3c5840d60d4ad43da2168a16491d33660249cba5085742f8f4d47209f558';

function connectionRefused(error, port) {
  const cause = error?.cause ?? error;
  return cause?.code === 'ECONNREFUSED' &&
    (cause.address === undefined || cause.address === '127.0.0.1') &&
    (cause.port === undefined || Number(cause.port) === port);
}

async function installedGuest(options, env) {
  const config = options.libraryConfigPath
    ? await readFile(options.libraryConfigPath, 'utf8').then(JSON.parse).catch(error => {
      if (error.code === 'ENOENT') return {};
      throw error;
    }) : {};
  const library = options.libraryRoot ?? env.MAX_HOLLOW_SOUL_LIBRARY ?? config.libraryRoot;
  const localData = env.LOCALAPPDATA || path.join(homedir(), '.local', 'share');
  const store = options.guestDataDir ?? env.HOLLOW_GUEST_SAVE_ROOT ?? config.guestDataDir ??
    path.join(localData, 'Phairo', 'HollowSoul', 'PublicCampaignGuests');
  if (!library || !path.isAbsolute(library) || !path.isAbsolute(store)) return null;
  const root = await realpath(library);
  const data = await realpath(store);
  const script = path.join(root, 'guest-host', 'server.mjs');
  const database = path.join(data, 'kilnreach-guests.sqlite');
  const privateSave = await lstat(path.join(data, 'kilnreach.sqlite')).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (privateSave || !(await lstat(script)).isFile() || !(await lstat(database)).isFile()) return null;
  const {DatabaseSync} = await import('node:sqlite');
  const check = new DatabaseSync(database, {readOnly:true, timeout:250});
  try {
    const {count} = check.prepare("SELECT count(*) AS count FROM sqlite_schema WHERE type='table' AND name IN ('guests','inputs','spoken_replies')").get();
    return count === 3 ? {root, data, script} : null;
  } finally {
    check.close();
  }
}

export function createGuestAuthority(options = {}) {
  const env = options.env ?? process.env;
  const upstream = new URL(options.upstreamOrigin);
  const authorityOrigin = options.authorityOrigin ?? env.HOLLOW_GUEST_ORIGIN ?? 'https://backupstrats.com';
  const authority = new URL(authorityOrigin);
  if (upstream.origin !== options.upstreamOrigin || upstream.protocol !== 'http:' || upstream.hostname !== '127.0.0.1' ||
      authority.protocol !== 'https:' || authority.origin !== authorityOrigin) {
    throw new Error('Invalid local campaign authority origins.');
  }
  const port = Number(upstream.port || 80);
  const timeout = options.startupTimeoutMs ?? 10000;
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 30000) throw new Error('Invalid campaign startup timeout.');
  let owned = null, pending = null, closing = null, closed = false;
  let archiveJob=null;

  async function readJournal(token){
    if(!/^[a-f0-9]{64}$/.test(token))return {status:401};
    const owner=createHash('sha256').update('hollow-soul:public-guest:v1:'+token).digest('hex');
    if(archiveJob)return archiveJob.owner===owner?archiveJob.promise:{status:503};
    const job={owner};
    archiveJob=job;
    job.promise=(async()=>{
      const installation=await installedGuest(options,env);
      if(!installation || closed)return {status:503};
      return new Promise((resolve,reject)=>{
        const worker=new Worker(new URL('./guest-journal.mjs',import.meta.url),{workerData:{...installation,owner}});
        job.worker=worker;
        worker.once('message',resolve);
        worker.once('error',reject);
        worker.once('exit',()=>resolve({status:503}));
      });
    })().finally(()=>{if(archiveJob===job)archiveJob=null;});
    return job.promise;
  }

  async function fullGuestHost(signal) {
    // A full guest store can resume a visitor with their existing cookie. Identify
    // that host from its published plate without creating a seat or borrowing a cookie.
    const asset = await fetch(new URL('/guest/plate/story-art/T1_Inspection_Plate.png', upstream), {
      headers:{Origin:authorityOrigin}, credentials:'omit', redirect:'manual', signal
    });
    const size = asset.headers.get('Content-Length');
    if (asset.status !== 200 || asset.headers.get('Content-Type')?.split(';')[0].trim() !== 'image/png' ||
        (size !== null && Number(size) !== plateBytes) || !asset.body) {
      await asset.body?.cancel();
      return false;
    }
    let bytes = 0;
    const digest = createHash('sha256');
    for await (const chunk of asset.body) {
      bytes += chunk.length;
      if (bytes > plateBytes) return false;
      digest.update(chunk);
    }
    return bytes === plateBytes && digest.digest('hex') === plateDigest;
  }

  async function readiness(deadline) {
    const signal = AbortSignal.timeout(Math.max(1, Math.min(1500, deadline - Date.now())));
    try {
      const result = await fetch(new URL('/guest/', upstream), {
        method:'HEAD', redirect:'manual', credentials:'omit', headers:{Origin:authorityOrigin},
        signal
      });
      if (result.status === 200 && result.headers.get('X-Hollow-Soul-Entry') === marker) return 'ready';
      if (result.status === 503 && result.headers.get('Retry-After') === '30' && await fullGuestHost(signal)) return 'ready';
      return 'unavailable';
    } catch (error) {
      return connectionRefused(error, port) ? 'refused' : 'unavailable';
    }
  }

  function launch(installed) {
    const child = spawn(process.execPath, [installed.script], {
      cwd:installed.root, windowsHide:true, stdio:'ignore',
      env:{...env, HOLLOW_GUEST_PORT:String(port), HOLLOW_GUEST_ORIGIN:authorityOrigin, HOLLOW_GUEST_SAVE_ROOT:installed.data}
    });
    const record = {child, ended:null};
    record.ended = new Promise(resolve => child.once('close', resolve));
    child.on('error', () => {}); // A failed spawn also emits close.
    owned = record;
    record.ended.then(() => { if (owned === record) owned = null; });
    return record;
  }

  async function recoverRefusal() {
    const deadline = Date.now() + timeout;
    const first = await readiness(deadline);
    if (first !== 'refused' || closed) return !closed && first === 'ready';
    let record = owned;
    if (!record) {
      const installed = await installedGuest(options, env);
      if (!installed || closed || Date.now() >= deadline) return false;
      // A separately launched copy may have opened the port while its installation was checked.
      const latest = await readiness(deadline);
      if (latest !== 'refused' || closed) return !closed && latest === 'ready';
      record = launch(installed);
    }
    while (!closed && Date.now() < deadline) {
      const state = await readiness(deadline);
      if (state === 'ready') return !closed;
      if (record !== owned) {
        // A competing process can win the bind. Only its verified response can admit a retry.
        return !closed && await readiness(deadline) === 'ready';
      }
      await delay(Math.max(1, Math.min(100, deadline - Date.now())));
    }
    return false;
  }

  return {
    readJournal,
    recover(error) {
      if (closed || !connectionRefused(error, port)) return Promise.resolve(false);
      pending ??= recoverRefusal().catch(() => false).finally(() => { pending = null; });
      return pending;
    },
    close() {
      if (closing) return closing;
      closed = true;
      if(archiveJob?.worker)void archiveJob.worker.terminate();
      const record = owned;
      closing = (async () => {
        if (record) {
          record.child.kill();
          const exited = await Promise.race([record.ended.then(() => true), delay(1000, false, {ref:false})]);
          if (!exited && record === owned) {
            record.child.kill('SIGKILL');
            await Promise.race([record.ended, delay(1000, undefined, {ref:false})]);
          }
        }
        await pending;
      })();
      return closing;
    }
  };
}
