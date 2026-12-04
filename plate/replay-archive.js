import {replayDigest} from './replay-digest.js';

// Domain separation keeps run, segment and page identities unambiguous.
export const replayChainStart = (trip, segment) =>
  replayDigest(JSON.stringify(['wf.max.segment.v1', trip, segment]));
export const replayChainNext = (previous, start, pageHash) =>
  replayDigest(JSON.stringify([previous, start, pageHash]));
