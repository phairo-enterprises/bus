import {WORLD_PLACES,createWorldLayout,worldToPlate,plateToWorld} from './world-landmarks.js?v=void-20261202-1';
import {arcadeColors,arcadeFinish,swatchCss} from './arcade-palette.js';

const initialSupport={halo:3,gears:2};
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
function linkURL(value) {
  let url;
  try { url=new URL(value); } catch {}
  if (!url || !['http:','https:'].includes(url.protocol)) throw new Error('Enter an HTTP or HTTPS web address.');
  return url.href;
}

export function createSharedPlates(catalog) {
  if (!catalog || !Number.isSafeInteger(catalog.version) || catalog.version<0 ||
      !Array.isArray(catalog.linkPlates) || !catalog.support) throw new Error('Invalid shared plate catalogue.');
  // Imported private scenes preserve unknown records. Every shared record
  // contributes to the same world geometry for every connected seat.
  const plates=createLocalPlates({...catalog,linkPlates:catalog.linkPlates.slice().sort(byId)});
  if (plates.places.filter(p=>p.url).length!==catalog.linkPlates.length ||
      !['halo','gears',...catalog.linkPlates.map(p=>p.id)].every(id=>
        Number.isSafeInteger(catalog.support[id]) && catalog.support[id]>=0)) {
    throw new Error('Incomplete shared plate catalogue.');
  }
  return plates;
}

export function createLocalPlates(app={}) {
  const links=[], ids=new Set(), urls=new Set(), support={...initialSupport};
  const records=Array.isArray(app.linkPlates)?app.linkPlates.slice():[];
  let next=1, layout=null, outerName=app.outerName;
  const journal=Array.isArray(app.journal)?app.journal.slice():[];
  function append(id,name,url) {
    if (typeof name!=='string' || !name.trim() || name.length>54) throw new Error('Enter a place name of 1–54 characters.');
    if (!/^link-[1-9]\d*$/.test(id) || ids.has(id)) throw new Error('The scene contains an invalid link plate ID.');
    const number=Number(id.slice(5));
    if (!Number.isSafeInteger(number) || number>=Number.MAX_SAFE_INTEGER) throw new Error('The link plate ID is out of range.');
    const href=linkURL(url);
    if (urls.has(href)) throw new Error('This link already has a plate.');
    const link={id,name:name.trim(),url:href};
    ids.add(id);urls.add(href);links.push(link);support[id]=1;next=Math.max(next,number+1);
    return link;
  }
  // Older files may carry unrecognized link records alongside playable ones.
  // Keep their original data on export; only create geometry for valid places.
  for (const link of records) {
    const n=typeof link?.id==='string' && /^link-[1-9]\d*$/.test(link.id) ? Number(link.id.slice(5)) : 0;
    if (Number.isSafeInteger(n) && n<Number.MAX_SAFE_INTEGER) next=Math.max(next,n+1);
    try {append(link?.id,link?.name,link?.url);} catch {}
  }
  for (const id of Object.keys(support)) {
    const votes=app.support?.[id];
    if (Number.isSafeInteger(votes) && votes>=0) support[id]=votes;
  }
  function arrange() {
    if (!links.length && support.halo===3 && support.gears===2) {layout=null;return;}
    const places=WORLD_PLACES.map(p=>({...p}));
    for (const link of links) places.push({...link,type:'city',color:swatchCss(arcadeFinish(arcadeColors.green).accent)});
    const cities=places.filter(p=>p.type==='city').sort((a,b)=>support[b.id]-support[a.id] || byId(a,b));
    cities.forEach((p,i)=>{
      const x=i<2?[-12,14][i]:Math.round(Math.cos(i*2.4)*(13+i*1.4));
      const z=i<2?[20,29][i]:Math.round(26+Math.sin(i*2.4)*(11+i*1.2));
      Object.assign(p,worldToPlate(x,0,z));
      p.arrival=worldToPlate(x,0,z-(p.url?1.4:3.9));
    });
    layout=createWorldLayout(places);
  }
  arrange();
  function add(name,url,tick) {
    const link=append('link-'+next,name,url);
    records.push({...link});
    arrange();
    journal.push({tick,kind:'create plate',data:{...link}});
    return link.id;
  }
  function vote(id,tick) {
    if (!Object.hasOwn(support,id)) throw new Error('Choose a community plate.');
    if (support[id]===Number.MAX_SAFE_INTEGER) throw new Error('This plate has reached the supported count.');
    support[id]++;
    arrange();
    const positions=(layout?.places ?? WORLD_PLACES).filter(p=>p.type==='city').map(p=>{
      const {x,z}=plateToWorld(p.x,p.y,p.z);
      return [p.id,x,z];
    });
    journal.push({tick,kind:'plate support',data:{id,support:support[id],positions}});
  }
  function visit(place,tick) {
    outerName=place.name;journal.push({tick,kind:'visit plate',data:{id:place.id,name:place.name}});
  }
  function snapshot() {
    return {linkPlates:records.slice(),support:{...app.support,...support},journal:journal.slice(),...(outerName?{outerName}:{})};
  }
  return {add,vote,visit,snapshot,get layout(){return layout;},get places(){return layout?.places ?? WORLD_PLACES;},
    votes:id=>support[id]};
}
