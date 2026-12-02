import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {PLATE_MAPS} from '../plate/plate-maps.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const digest=bytes=>createHash('sha256').update(bytes).digest('base64');
const hex=bytes=>createHash('sha256').update(bytes).digest('hex');
const filename=url=>path.join(root,...url.split('/').filter(Boolean));
const data='/plate/map-data/', catalog=[], chunks=[];
const check=process.argv.includes('--check');
async function output(url,content){
  if(!check){await writeFile(filename(url),content);return;}
  const saved=await readFile(filename(url),'utf8').catch(()=>null);
  if(saved!==content)throw new Error('Map stream release file needs regeneration: '+url);
}
if(!check)await mkdir(filename(data),{recursive:true});
for(const campaign of new Set(PLATE_MAPS.map(map=>map.campaign))){
  const maps=PLATE_MAPS.filter(map=>map.campaign===campaign);
  for(let i=0;i<maps.length;i+=16){
    const batch=maps.slice(i,i+16), payload=JSON.stringify(batch)+'\n';
    const url=data+campaign.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Math.floor(i/16)+'.json';
    const ref={url,integrity:'sha256-'+digest(payload),bytes:Buffer.byteLength(payload)};
    const chunk=chunks.push(ref)-1;
    await output(url,payload);
    for(const {id,name,description,campaign} of batch)catalog.push({id,name,description,campaign,chunk});
  }
}
await output('/plate/map-catalog.js','// Generated from the authored course definitions by tools/build-map-stream.mjs.\n'+
  'export const MAP_CHUNKS='+JSON.stringify(chunks)+';\nexport const MAP_CATALOG='+JSON.stringify(catalog)+';\n');

const files={}, startup=new Set(), visited=new Set();
function local(spec,base){
  if(!spec || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(spec))return null;
  const url=new URL(spec,'https://map.invalid'+base);
  return /\.(?:m?js|html|css|png|svg|webp|jpg|woff2?|webmanifest)$/.test(url.pathname)?url.pathname:null;
}
async function visit(file){
  if(visited.has(file))return;
  visited.add(file);
  const bytes=await readFile(filename(file));
  files[file]={integrity:'sha256-'+digest(bytes),bytes:bytes.length};
  const source=bytes.toString('utf8');
  const refs=[];
  if(file.endsWith('.html')){
    for(const match of source.matchAll(/(?:src|href)=["']([^"']+)["']/g))refs.push(match[1]);
    for(const match of source.matchAll(/\bimport\(\s*["']([^"']+)["']/g))refs.push(match[1]);
  }else if(file.endsWith('.js')){
    for(const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g))refs.push(match[1]);
  }else if(file.endsWith('.css')){
    for(const match of source.matchAll(/url\(\s*["']?([^)"']+)/g))refs.push(match[1]);
  }
  for(const spec of refs){
    const dest=local(spec,file);
    if(!dest || !await stat(filename(dest)).then(s=>s.isFile(),()=>false))continue;
    if(file.endsWith('.html') && !dest.endsWith('plate-ui.js'))startup.add(dest);
    await visit(dest);
  }
}
for(const file of ['/index.html','/plate/index.html','/arcade.html','/world/index.html','/arcade.webmanifest']){
  startup.add(file);await visit(file);
}
// The shell mounts the game via its own fetch and module import. A retried
// import changes the query string, while the manifest verifies its bytes.
await visit('/plate/plate-ui.js');
// These are immutable application dependencies. Install them independently
// of course data so a panel opened for the first time offline can still load.
for(const url of Object.keys(files))startup.add(url);
for(const chunk of chunks)files[chunk.url]={integrity:chunk.integrity,bytes:chunk.bytes,chunk:true};
const manifest=JSON.stringify({files:Object.fromEntries(Object.entries(files).sort(([a],[b])=>a<b?-1:a>b?1:0)),
  startup:[...startup].sort()})+'\n';
await output('/map-stream-manifest.json',manifest);
await output('/map-stream-version.js','// Generated from the verified static map and shell assets.\n'+
  'export const version='+JSON.stringify(hex(manifest))+';\nexport const integrity='+JSON.stringify('sha256-'+digest(manifest))+';\n');
