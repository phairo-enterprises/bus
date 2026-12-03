import {createHash} from 'node:crypto';
import {access,readFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const base='/api/hollow-soul/';
const routes=[
  ['POST',/^binding$/],
  ['GET',/^v47\/(crosswell|waterline)\/api\/(state|scene)$/],
  ['POST',/^v47\/(crosswell|waterline)\/api\/action$/],
  ['GET',/^party\/(tinwater|mill-verge)\/state$/],
  ['POST',/^party\/(tinwater|mill-verge)\/command$/],
  ['GET',/^quiet-station\/state$/],
  // The Preserve authority validates the command and its revision.
  ['POST',/^quiet-station\/[a-z]+(?:-[a-z]+)*$/]
];

function json(res,status,body){
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(JSON.stringify(body));
}

export function createLocalEditionLibrary({game,root,data,env=process.env}){
  const origin=new URL(game);
  if(origin.hostname!=='127.0.0.1')throw Error('The private library requires a loopback host');
  let authority;
  async function locate(){
    let config={};
    if(!env.MAX_HOLLOW_SOUL_LIBRARY){
      try{config=JSON.parse(await readFile(path.join(data,'hollow-soul-library.json'),'utf8'));}
      catch(error){if(error.code!=='ENOENT')throw error;}
    }
    const libraryRoot=env.MAX_HOLLOW_SOUL_LIBRARY || config.libraryRoot || root;
    const dataRoot=env.MAX_HOLLOW_SOUL_DATA || config.dataRoot || path.join(libraryRoot,'private-play-data');
    if(!path.isAbsolute(libraryRoot) || !path.isAbsolute(dataRoot))throw Error('Library paths must be absolute');
    const module=path.join(libraryRoot,'campaign-server','server.mjs');
    await access(module);
    const resolved=path.resolve(dataRoot);
    const libraryId=createHash('sha256').update(process.platform==='win32'?resolved.toLowerCase():resolved).digest('hex').slice(0,24);
    return {module,libraryId,dataDir:path.join(resolved,'hollow-soul')};
  }
  let location;
  async function handle(req,res){
    if(req.headers.host!==origin.host || (req.headers.origin && req.headers.origin!==origin.origin) ||
       (req.headers['sec-fetch-site'] && !['same-origin','none'].includes(req.headers['sec-fetch-site']))){
      json(res,403,{error:'Open the local cabinet on this computer.'});return;
    }
    const raw=req.url.slice(base.length);
    const route=raw.replace(/^profile\/[a-f0-9]{64}\//,'');
    const discovery=raw==='library' && req.method==='GET';
    if(!discovery && !routes.some(([method,pattern])=>method===req.method && pattern.test(route))){
      json(res,404,{error:'Unknown local campaign operation.'});return;
    }
    if(req.method==='POST' && req.headers.origin!==origin.origin){json(res,403,{error:'Origin required.'});return;}
    try{
      location ??= locate().catch(error=>{location=null;throw error;});
      const library=await location;
      if(discovery){
        const hasSeat=/(?:^|;\s*)__Secure-hs-cabinet=[a-f0-9]{64}(?:;|$)/.test(req.headers.cookie || '');
        json(res,200,{libraryId:library.libraryId,hasSeat});return;
      }
      authority ??= import(pathToFileURL(library.module).href).then(({createCampaignApi})=>
        createCampaignApi({origin:game,dataDir:library.dataDir})).catch(error=>{authority=null;throw error;});
      await (await authority).handle(req,res);
    }catch(error){json(res,error.code==='ENOENT'?404:503,{error:'Local campaign library unavailable.'});}
  }
  return {handle,async close(){if(authority)await (await authority).close();}};
}
