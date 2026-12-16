import {createHash} from 'node:crypto';
import {releaseInputs,manifestEdit,selectRelease} from './release-edits.mjs';
import {readFile,readdir,writeFile,mkdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {PLATE_MAPS} from '../plate/plate-maps.js';

import {createWorldTerrain} from '../plate/world-terrain.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {workshopSourceShapes} from './workshop-source-shapes.mjs';
import {worldSpace,WORLD_PLACES} from '../plate/world-landmarks.js';
import {PLATE_DEVICES} from '../plate/plate-devices.js';
import {lightHubCatalog} from './light-hub-catalog.mjs';
import {EngineLessons} from '../tutorial-catalog.js';
import {createTutorialMap} from '../plate/tutorial-rooms.js';
import {hollowSoulRooms} from '../plate/hollow-soul-native-geometry.js';
import {hollowSoulCriticalRooms} from '../plate/hollow-soul-critical-geometry.js';
import {planarPoint} from '../plate/hollow-soul-critical-walk.js';
import {charts as preserveCharts} from '../plate/hollow-soul-preserve-campaign-map.js';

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
await output('/spacetimedb/src/workshop-source-shapes.mjs',workshopSourceShapes());
for(const campaign of new Set(PLATE_MAPS.map(map=>map.campaign))){
  const maps=PLATE_MAPS.filter(map=>map.campaign===campaign);
  for(let i=0;i<maps.length;i+=16){
    const batch=maps.slice(i,i+16), payload=JSON.stringify(batch)+'\n';
    const url=data+campaign.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Math.floor(i/16)+'.json';
    const ref={url,integrity:'sha256-'+digest(payload),bytes:Buffer.byteLength(payload)};
    // The registered Jungle no longer loads the legacy opening chunk.
    // Keep the authored Peaks course available for the first offline visit.
    if(batch.some(map=>map.id==='rat-002'))ref.startup=true;
    const chunk=chunks.push(ref)-1;
    await output(url,payload);
    for(const {id,name,description,campaign,sourceScenario} of batch)catalog.push({id,name,description,campaign,chunk,sourceScenario});
  }
}
await output('/plate/map-catalog.js','// Generated from the authored course definitions by tools/build-map-stream.mjs.\n'+
  'export const MAP_CHUNKS='+JSON.stringify(chunks)+';\nexport const MAP_CATALOG='+JSON.stringify(catalog)+';\n');

// A slab belongs to one file. Every cell touched by its closed footprint points
// to that owner, retaining the original endpoints on both sides of a seam.
const terrain=createWorldTerrain(worldToPlate), cellSize=4096, owners=new Map(), cells=new Map();
const cell=v=>Math.floor(v/cellSize), key=(x,z)=>x+','+z;
const overview=[], refs={};
for (const [order,p] of terrain.entries()) {
  const owner=key(cell((p.minX+p.maxX)/2),cell((p.minZ+p.maxZ)/2));
  if (!owners.has(owner)) owners.set(owner,[]);
  owners.get(owner).push([order,p]);
  for(let x=cell(p.minX);x<=cell(p.maxX);x++)for(let z=cell(p.minZ);z<=cell(p.maxZ);z++){
    const area=key(x,z);
    if(!cells.has(area))cells.set(area,new Set());
    cells.get(area).add(owner);
  }
  // Preserve existing editor and population anchors. The visual overview also
  // needs signed grades and exact thickness before a collision tile is loaded.
  const coarse=n=>Math.round(n/32)*32;
  overview.push([p.id,p.region,owner,p.color,p.minX,p.minZ,p.floor,
    p.maxX,p.maxZ,
    coarse(p.floor+((p.gradeX??0)+(p.gradeZ??0))/2),Math.max(8,coarse(p.thickness)),
    p.thickness,...(p.gradeZ?[p.gradeX??0,p.gradeZ]:p.gradeX?[p.gradeX]:[])]);
}
for(const [owner,rows] of owners) {
  const payload=JSON.stringify(rows)+'\n',url=data+'court-'+owner.replace(',','_')+'-'+hex(payload).slice(0,16)+'.json';
  const ref={url,integrity:'sha256-'+digest(payload),bytes:Buffer.byteLength(payload)};
  refs[owner]=ref;chunks.push(ref);await output(url,payload);
}
const edges={minX:Math.min(...terrain.map(p=>p.minX)),maxX:Math.max(...terrain.map(p=>p.maxX)),minZ:Math.min(...terrain.map(p=>p.minZ)),maxZ:Math.max(...terrain.map(p=>p.maxZ))};
await output('/plate/courtyard-catalog.js',
  '// Generated from the authored courtyard by tools/build-map-stream.mjs.\n'+
  'export const TERRAIN_CELL_SIZE='+cellSize+';\nexport const TERRAIN_BOUNDS='+JSON.stringify(edges)+';\n'+
  'export const TERRAIN_CELLS='+JSON.stringify(Object.fromEntries([...cells].map(([id,set])=>[id,[...set].sort()])))+';\n'+
  'export const TERRAIN_CHUNKS='+JSON.stringify(refs)+';\n'+
  'export const TERRAIN_OVERVIEW='+JSON.stringify(overview)+'.map(([id,region,owner,color,minX,minZ,floor,maxX,maxZ,previewFloor,thickness,previewThickness,previewGradeX,previewGradeZ])=>({id,region,owner,color,minX,minZ,floor,maxX,maxZ,previewFloor,thickness,previewThickness,previewGradeX,previewGradeZ}));\n');

const streamedIds=new Set(terrain.map(p=>p.id));
const lighting=lightHubCatalog(worldSpace.plates.filter(p=>!streamedIds.has(p.id)),WORLD_PLACES,PLATE_DEVICES,worldSpace.solids,
  {cellSize,cells:Object.fromEntries(cells),chunks:refs});
const lessonSpace=createTutorialMap(EngineLessons).space;
const lessonLighting=lightHubCatalog(lessonSpace.plates,[],[],lessonSpace.solids,{cellSize,cells:{},chunks:{}});
await output('/plate/light-hub-cells.js','// Generated by tools/build-map-stream.mjs.\nexport const LIGHT_HUB_CELLS='+JSON.stringify(lighting.hub)+
  ';\nexport const TUTORIAL_LIGHT_CELLS='+JSON.stringify(lessonLighting.hub)+';\n');
await output('/spacetimedb/src/light-hub-catalog.mjs','// Generated by tools/build-map-stream.mjs.\nexport const LIGHT_HUB_PLATES='+JSON.stringify(lighting.rows)+
  ';\nexport const TUTORIAL_LIGHT_PLATES='+JSON.stringify(lessonLighting.rows)+';\n');

// The client and the lighting host agree on one revision per fixed authored
// room. Parked bodies, journal contents and player profile never enter a key.
const packetDirectory=filename('/games/hollow-soul/rooms/');
const packetFiles=(await readdir(packetDirectory)).filter(name=>name.endsWith('.json')).sort();
const openingRooms={},openingFixtures={},openingContacts=new Map(),openingScripts={};
for(const name of packetFiles){
  const packet=JSON.parse(await readFile(path.join(packetDirectory,name),'utf8'));
  const id=packet.room?.id;
  if(packet.schema!=='max.hollow-soul-room.v1' || !id || openingRooms[id])
    throw Error('Invalid or duplicate Hollow Soul room packet: '+name);
  openingRooms[id]=packet.room;
  openingFixtures[id]=packet.fixtures;
  for(const contact of packet.contacts){
    const previous=openingContacts.get(contact.id);
    if(!contact.rooms.includes(id) || previous && JSON.stringify(previous)!==JSON.stringify(contact))
      throw Error('Inconsistent contact '+contact.id+' in '+name);
    openingContacts.set(contact.id,contact);
  }
  for(const script of packet.interactions){
    if(script.objectId!==id || openingScripts[script.id])throw Error('Invalid or duplicate interaction '+script.id+' in '+name);
    openingScripts[script.id]=script;
  }
}
const packetCatalog={openingRooms,openingFixtures,openingContacts:[...openingContacts.values()],openingScripts};
await output('/plate/hollow-soul-room-packets.js',
  '// Generated from games/hollow-soul/rooms/ by tools/build-map-stream.mjs.\n'+
  Object.entries(packetCatalog).map(([name,value])=>'export const '+name+'='+JSON.stringify(value)+';\n').join(''));

const roomArt=['hollow-soul-native-geometry','hollow-soul-native-fixtures','hollow-soul-rooms','hollow-soul-floor',
  'hollow-soul-scenery','hollow-soul-fixture-view','arcade-palette','hollow-soul-critical-geometry',
  'hollow-soul-critical-walk','hollow-soul-preserve-campaign-map','hollow-soul-room-packets'];
const roomArtRevision=hex(Buffer.concat(await Promise.all(roomArt.map(id=>readFile(filename('/plate/'+id+'.js'))))));
const roomBounds=new Map(Object.entries(hollowSoulRooms).filter(([id])=>id!=='pocket:G1R-bike-site').map(([id,r])=>[id,r.bounds]));
for(const [id,room] of preserveCharts)if(!room.vertices)roomBounds.set('preserve/'+id,room.bounds);
for(const [id,room] of Object.entries(hollowSoulCriticalRooms)){
  const points=room.localPolygon.map(p=>planarPoint(room,p)),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  roomBounds.set('critical/'+id,{minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)});
}
const roomLighting=Array.from(roomBounds,([id,bounds])=>[id,bounds.minX,bounds.maxX,bounds.minY,bounds.maxY,
  'room1-'+hex(JSON.stringify([id,bounds,roomArtRevision])).slice(0,16)]);
await output('/plate/room-light-catalog.js','// Generated from fixed campaign room geometry and scenery.\n'+
  'export const roomLightCatalog='+JSON.stringify(roomLighting)+';\n');

// Scene references track the authored environment and simulator, independently
// of release stamps and unrelated user interface edits. The generated terrain
// catalog includes the SHA-256 of every streamed collision tile.
const sceneSources=['map-catalog','courtyard-catalog','courtyard-stream','world-landmarks','world-coordinates',
  'recovered-blocks','recovered-jungle','recovered-terrain','survey-support','shared-jungle-ground','shared-jungle-world','shared-jungle','rat-maps',
  'plate-devices','arcade-court','arcade-district','activities-world','starting-district',
  'city-tectonics','city-example-layout','local-link-plates','community-workshop-geometry',
  'plate-workshop','workshop-parts','workshop-contacts','plate-runtime','plate-movement',
  'zero-jumps','course-depth','chamber-collision','tectonic-plates','nook-ride','nook-tracks',
  'community-assembly','community-geometry','community-drift','city-tectonic-entries','city-footprint',
  'world-basin','museum-anchors','museum-excerpts','dev-spiral-path','workshop-geometry',
  'browser-workshop-geometry','editor-document','editor-mesh','editor-face-contact','plate-fields',
  'restaurant-sections','gauge-city-roster','hollow-soul-supercuts'];
async function sourceRevision(ids){
  return hex(JSON.stringify(await Promise.all(ids.map(async id=>
    [id,hex(await readFile(filename('/plate/'+id+'.js')))]))));
}
const sceneRevision=await sourceRevision(sceneSources);
// A retained phone fit uses the level runner plane, independent of changes to
// the authored city. Include the actual decoder and fitting code in its key.
const phoneRevision=await sourceRevision(['phone-traversal','phone-fit-checkpoints','community-geometry',
  'plate-movement','zero-jumps','course-depth','chamber-collision','tectonic-plates',
  'workshop-contacts','nook-ride','nook-tracks']);
await output('/plate/scene-environment.js','// Generated by tools/build-map-stream.mjs from sceneSources.\n'+
  'export function sceneEnvironment(mapId){return {mapId,revision:mapId==="phone-runner-plane"?'+
    JSON.stringify(phoneRevision)+':'+JSON.stringify(sceneRevision)+'};}\n');

// A cold title can open the board before a late font response. Include the
// original WOFFs in the existing blocking keycap styles, with the original
// file addresses as fallbacks for readers that disallow data URLs.
const styleHashes=new Map();
for(const [sheet,family,file] of [
  ['display-fonts.css','Locus Bitmap','locus.woff'],
  ['text-font.css','Locus Text','locus-text.woff']
]){
  const dir='/plate/locus/',bytes=await readFile(filename(dir+file));
  if(bytes.toString('ascii',0,4)!=='wOFF')throw Error('Invalid Locus font '+file);
  const source=[
    '/* Generated from '+file+' by tools/build-map-stream.mjs. */',
    '@font-face {',
    "  font-family: '"+family+"';",
    "  src: url('data:font/woff;base64,"+bytes.toString('base64')+"') format('woff'),",
    "       url('./"+file+"') format('woff');",
    '  font-weight: 400;',
    '  font-style: normal;',
    '  font-display: swap;',
    '}',''
  ].join('\n');
  await output(dir+sheet,source);
  styleHashes.set(dir+sheet,hex(source));
}
// The browser follows nested @imports before installation. Address them
// exactly like the installed styles so the verified cold cache can reuse them.
for(const file of ['/plate/locus/keycaps.css','/plate/locus/locus.css','/plate/locus/game-type.css','/command-board.css']){
  const source=await readFile(filename(file),'utf8');
  const next=source.replace(/(@import\s+url\(['"])([^'"?]+)(?:\?asset=[a-f0-9]+)?(['"]\);)/g,(all,open,path,close)=>{
    const hash=styleHashes.get(new URL(path,'https://map.invalid'+file).pathname);
    return hash?open+path+'?asset='+hash+close:all;
  });
  if(next!==source)await output(file,next);
  styleHashes.set(file,hex(next));
}

const files={}, startup=new Set(), visited=new Set(), modulePaths=new Map();
function local(spec,base){
  if(!spec || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(spec))return null;
  const url=new URL(spec,'https://map.invalid'+base);
  const tourFixture=url.pathname.startsWith('/local-world/cards/') && url.pathname.endsWith('.json');
  return tourFixture || url.pathname==='/plate/rat-course/atlas/progress.json' ||
    url.pathname==='/plate/rat-course/atlas/progress-park.json' || /\.(?:m?js|html|css|png|svg|webp|jpg|woff2?|webmanifest)$/.test(url.pathname)?url.pathname:null;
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
  }else if(/\.m?js$/.test(file)){
    for(const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g))refs.push(match[1]);
  }else if(file.endsWith('.css')){
    for(const match of source.matchAll(/url\(\s*["']?([^)"']+)/g))refs.push(match[1]);
  }
  for(const spec of refs){
    const dest=local(spec,file);
    // The standalone Node simulator can import the authored definitions.
    // The browser uses the generated spatial catalog and verified tiles.
    if(file==='/plate/world-landmarks.js' && dest==='/plate/world-terrain.js')continue;
    if(!dest || !await stat(filename(dest)).then(s=>s.isFile(),()=>false))continue;
    if(/\.m?js$/.test(file) && /\.(?:m?js|json)$/.test(dest)){
      const resolved=new URL(spec,'https://map.invalid'+file);
      modulePaths.set(dest+resolved.search,dest);
    }
    if(file.endsWith('.html') && !dest.endsWith('plate-ui.js'))startup.add(dest);
    await visit(dest);
  }
}
for(const file of ['/index.html','/plate/index.html','/arcade.html','/world/index.html','/world/classic.html','/arcade.webmanifest',
  '/axiom-gauge/index.html',
  '/plate/hollow-soul-assets/T1_Inspection_Plate.png','/plate/hollow-soul-assets/highfold-door.webp']){
  startup.add(file);await visit(file);
}
// The shell mounts the game via its own fetch and module import. A retried
// import changes the query string, while the manifest verifies its bytes.
await visit('/plate/plate-ui.js');
// Install the reachable application, including panels first opened offline.
for(const url of Object.keys(files))startup.add(url);
// Keep verified archive addresses without preloading unused survey artwork.
// A release importing the textured mount still needs its images offline.
const archive='/plate/survey-materials.js';
await visit(archive);
modulePaths.set(archive,archive);
const {finishData}=await import('../plate/recovered-finishes.js');
for(const image of finishData.images){
  const url='/plate/'+image;
  await visit(url);
  if(startup.has(archive))startup.add(url);
}
// Native imports with query strings are distinct module identities. Map each
// authored spelling to one content address, including imports inside a cached
// parent module. The same URLs also work through the pathname-based worker.
modulePaths.set('/plate/plate-ui.js','/plate/plate-ui.js');
function assetURL(file){
  const digest=Buffer.from(files[file].integrity.slice(7),'base64').toString('hex');
  return file+(file==='/map-bootstrap.js'?'?boot=':'?asset=')+digest;
}
const imports=Object.fromEntries([...modulePaths.keys()].sort().map(key=>[key,assetURL(modulePaths.get(key))]));
const titles=new Map();
for(const file of ['/plate/index.html','/index.html']){
  titles.set(file,await readFile(filename(file),'utf8'));
}
function stampTitles(build){
  const documents=new Map();
  // Hash the mounted screen first so the outer shell points at those exact bytes.
  for(const [file,source] of titles){
    const metadata=/\bdata-title-build="[0-9a-f]{12}"/g;
    if([...source.matchAll(metadata)].length!==1)throw Error('Expected one title build identifier in '+file);
    let stamped=source.replace(metadata,'data-title-build="'+build+'"')
      .replace(/(<script type="importmap" id="release-imports">)[\s\S]*?(<\/script>)/,
        (_,open,close)=>open+JSON.stringify({imports})+close)
      .replace(/\b(src|href|data-plate-module|data-plate-document)="([^"]+)"/g,(attribute,name,spec)=>{
        const target=local(spec,file);
        if(!files[target] || !(/\.(?:js|css)$/.test(target) || name==='data-plate-document'))return attribute;
        return name+'="'+assetURL(target)+'"';
      })
      // A first, uncontrolled title can run classic scripts before the
      // worker verifies the offline copy. Pin the launcher and renderer here.
      .replace(/(<script src="(\/(?:main\.js|vendor\/three-r128\.min\.js))\?asset=[a-f0-9]{64}")(?: integrity="[^"]*")?/g,
        (_,tag,path)=>tag+' integrity="'+files[path].integrity+'"');
    if(file==='/plate/index.html'){
      const screen=stamped.replace(/(<main id="plate")(?: data-screen-id="[0-9a-f]+")?/, '$1');
      stamped=screen.replace('<main id="plate"', '<main id="plate" data-screen-id="'+hex(screen).slice(0,12)+'"');
    }
    files[file]={integrity:'sha256-'+digest(stamped),bytes:Buffer.byteLength(stamped)};
    documents.set(file,stamped);
  }
  return documents;
}
for(const chunk of chunks){
  const file=files[chunk.url]={integrity:chunk.integrity,bytes:chunk.bytes,chunk:true};
  if(chunk.startup){
    file.startup=true;
    startup.add(chunk.url);
  }
}
// Service workers lack page import maps. Derive worker-only copies for
// modules with dependencies. Keep leaf, page and Node sources unchanged.
const workerRoot='/plate/worker/', workerPaths=new Map(), workerOutputs=new Map();
const namedImport=/^import[ \t]+\{[\w, \t]+\}[ \t]+from[ \t]+(['"])\.\/([\w-]+\.js)\1;[ \t]*(?=\r?$)/gm;
function checkWorkerImports(file,source,pattern){
  // Reject unsupported links, including re-exports. Moving a module
  // would also change the base URL seen by import.meta.
  const rest=source.replace(pattern,'').replace(/^[ \t]*\/\/.*$/gm,'');
  if(/\bimport\b|\bexport\b(?!\s+(?:async\s+)?(?:function|const|let|var|class)\b)/.test(rest))
    throw Error('Unsupported worker module dependency in '+file);
}
async function workerModule(name){
  if(workerPaths.has(name)){
    if(!workerPaths.get(name))throw Error('Cyclic worker dependency at '+name);
    return workerPaths.get(name);
  }
  workerPaths.set(name,null);
  const file='/plate/'+name,source=await readFile(filename(file),'utf8');
  if(files[file]?.integrity!=='sha256-'+digest(source))throw Error('Unverified worker source '+file);
  checkWorkerImports(file,source,namedImport);
  const links=new Map();
  for(const [,,child] of source.matchAll(namedImport)){
    const target=await workerModule(child);
    links.set(child,(target.startsWith(workerRoot)?'./':'../')+child+assetURL(target).slice(target.length));
  }
  const target=links.size?workerRoot+name:file;
  if(links.size){
    if(files[target])throw Error('Worker module already in the page graph: '+target);
    const result='// Generated from '+file+' by tools/build-map-stream.mjs. Edit the source module.\n'+
      source.replaceAll('\r\n','\n').replace(namedImport,(line,quote,child)=>line.replace('./'+child,links.get(child)));
    files[target]={integrity:'sha256-'+digest(result),bytes:Buffer.byteLength(result)};
    workerOutputs.set(target,result);
  }
  workerPaths.set(name,target);
  return target;
}
const workerStorage=await workerModule('map-storage.js');
const storageHash=Buffer.from(files[workerStorage].integrity.slice(7),'base64').toString('base64url');
// Ignore only the generated stamps when identifying the worker implementation.
// A worker-only edit must produce a new release URL without a self-hash cycle.
const workerFile='/map-stream-worker.js';
const workerSource=await readFile(filename(workerFile),'utf8');
const entryImport=/^(import \{[\w, ]+\} from ')\.\/plate\/(?:worker\/)?map-storage\.js\?asset=[\w-]{43}';/;
checkWorkerImports(workerFile,workerSource,entryImport);
// Only the generated JSON literal joins the existing stamp placeholders.
// Keep all executable logic inside the digest. A second or non-JSON field
// cannot be excluded from worker identity.
const patchLine=/^const manifestChange=(.+);$/gm;
const literals=Array.from(workerSource.matchAll(patchLine));
if(literals.length!==1 || literals[0][1].length>8192)throw Error('Expected one bounded manifest change');
const saved=JSON.parse(literals[0][1]);
if(JSON.stringify(saved)!==literals[0][1])throw Error('Expected canonical manifest data');
const workerTemplate=workerSource
  .replace(patchLine,'const manifestChange=null;')
  .replace(/const version="[0-9a-f]{64}";/,'const version="__RELEASE__";')
  .replace(entryImport,"$1."+workerStorage+"?asset=__STORAGE__';");
if(!entryImport.test(workerSource) || !workerTemplate.includes('__RELEASE__'))
  throw Error('The release worker is missing its generated stamp.');
if(!check)await mkdir(filename(workerRoot),{recursive:true});
for(const [url,content] of workerOutputs)await output(url,content);
// Use --reuse-from <verified prior release directory> for a release comparison.
// An ordinary build or --check can reproduce the result from a clean archive.
// The public asset URLs stay canonical. Fetch whole files when the installed
// bytes cannot prove an exact optional edit, including every initial install.
const reuseOption=process.argv.indexOf('--reuse-from');
if(reuseOption>=0 && !process.argv[reuseOption+1])throw Error('Expected a prior release directory');
const printable=workerTemplate.includes('const releaseChange=manifestProof(manifestChange);');
const inputs=await releaseInputs(root,files,startup,reuseOption<0?undefined:process.argv[reuseOption+1]);
function serializeManifest(updates){
  return JSON.stringify({worker:'sha256-'+digest(workerTemplate),files:Object.fromEntries(Object.entries(files).sort(([a],[b])=>a<b?-1:a>b?1:0)),
    startup:[...startup].sort(),updates})+'\n';
}
const result=selectRelease(inputs,updates=>{
  // Fingerprint the full release with blank identifiers, then hash the actual published bytes.
  stampTitles('000000000000');
  const titleBuild=hex(serializeManifest(updates)).slice(0,12);
  const documents=stampTitles(titleBuild);
  const manifest=serializeManifest(updates);
  const marker='// Generated from the verified static map and shell assets.\n'+
    'export const version='+JSON.stringify(hex(manifest))+';\nexport const integrity='+JSON.stringify('sha256-'+digest(manifest))+';\n'+
    'export const titleBuild='+JSON.stringify(titleBuild)+';\n';
  const sameRelease=workerSource.includes('const version="'+hex(manifest)+'";');
  const change=manifestEdit(inputs.priorBytes,Buffer.from(manifest),sameRelease?saved:null,printable);
  const worker=workerTemplate.replace('__RELEASE__',hex(manifest)).replace('__STORAGE__',storageHash)
    .replace(patchLine,()=>'const manifestChange='+JSON.stringify(change)+';');
  return {documents,manifest,marker,worker,change};
});
for(const [file,document] of result.documents)await output(file,document);
await output('/map-stream-manifest.json',result.manifest);
await output('/map-stream-version.js',result.marker);
await output(workerFile,result.worker);
