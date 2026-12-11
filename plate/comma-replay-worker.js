import {appendTrailChunk, appendReplayPage, importTrailArchive, listTrailSegments, readReplayPages, readTrailSamples} from './comma-trail-store.js';
import {exportDriveReplay} from './comma-replay-archive.js';
import {importTrailFile} from './comma-trail-import.js';
import {exportDriveObservations} from './pass-app-observation-archive.js';

export const replayOperations = {appendTrailChunk, appendReplayPage, importTrailArchive, listTrailSegments,
  readReplayPages, readTrailSamples, importTrailFile, exportDriveObservations,
  exportDrive:rows => exportDriveReplay(rows, readReplayPages, listTrailSegments)};

if (typeof DedicatedWorkerGlobalScope !== 'undefined' && globalThis instanceof DedicatedWorkerGlobalScope) {
  globalThis.onmessage = async ({data:{id, operation, args}}) => {
    try {
      if (!Object.hasOwn(replayOperations, operation)) throw Error('Unknown replay operation.');
      globalThis.postMessage({id, result:await replayOperations[operation](...args)});
    } catch (error) {
      globalThis.postMessage({id, error:error.message});
    }
  };
}
