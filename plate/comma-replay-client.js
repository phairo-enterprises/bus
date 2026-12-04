import {replayOperations} from './comma-replay-worker.js';

let worker, unavailable = false, sequence = 0;
const pending = new Map();
function run(operation, ...args) {
  if (!worker && !unavailable && typeof Worker === 'function') {
    try {
      worker = new Worker(new URL('./comma-replay-worker.js', import.meta.url), {type:'module'});
      worker.onmessage = ({data}) => {
        const request = pending.get(data.id);
        if (!request) return;
        pending.delete(data.id);
        if (data.error) request.reject(Error(data.error));
        else request.resolve(data.result);
      };
      worker.onerror = () => {
        unavailable = true;
        worker.terminate();
        worker = undefined;
        for (const request of pending.values()) request.reject(Error('Replay worker interrupted. Retry the capture or import.'));
        pending.clear();
      };
    } catch { unavailable = true; }
  }
  if (!worker) return replayOperations[operation](...args);
  return new Promise((resolve,reject) => {
    const id = ++sequence;
    pending.set(id,{resolve,reject});
    try { worker.postMessage({id,operation,args}); }
    catch (error) { pending.delete(id); reject(error); }
  });
}

export const appendDrivingChunk = chunk => run('appendTrailChunk', chunk);
export const appendDrivingPage = page => run('appendReplayPage', page);
export const importDrivingArchive = archive => run('importTrailArchive', archive);
export const listDrivingSegments = () => run('listTrailSegments');
export const importDrivingFile = file => run('importTrailFile', file);
export const exportDrivingReplay = rows => run('exportDrive', rows);
export const readDrivingPages = (...args) => run('readReplayPages', ...args);
export const readDrivingSamples = (...args) => run('readTrailSamples', ...args);
export const fitOriginalCarClip = (...args) => run('fitCaptureClip',...args);
export const fitLiveCarClip = points => run('fitMeasuredClip',points);
