// Host-only archive utility. Archived frames include both participants' inputs.
import {access} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createCardApi} from './server.mjs';

const [action,dataDir,matchId,directory,sha256,...extra]=process.argv.slice(2);
if(!['export','import'].includes(action) || !dataDir || !matchId || !directory || extra.length ||
   (action==='import' ? !/^[a-f0-9]{64}$/.test(sha256??'') : sha256!==undefined)){
  throw Error('Usage: node replay.mjs export <cards-data-directory> <table-id> <new-archive-directory>\n'+
    '       node replay.mjs import <cards-data-directory> <new-table-id> <archive-directory> <sha256>');
}
await access(join(dataDir,'tables.sqlite'));
const api=createCardApi({dataDir});
try {
  const result=action==='export' ? await api.exportPlatformer(matchId,resolve(directory))
    : await api.importPlatformer(matchId,resolve(directory),sha256);
  console.log(JSON.stringify(result));
} finally {await api.close();}
