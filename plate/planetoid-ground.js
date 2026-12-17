// Small authored junction survey in MAX units. Y is height above the court.
// Decide the connections before choosing any geometry or reading the seed.
import {court} from './arcade-court.js';
import {createWorkshop,shapeDefaults,composeWorkshop} from './plate-workshop.js';
import {workshopStorageKey} from './workshop-revisions.js';
import {expandWorkshopParts} from './workshop-parts.js';
import {plateContains,plateFloorAtFixed} from './tectonic-plates.js';
import {PLATE_SCALE} from './plate-movement.js';
import {replayDigest} from './replay-digest.js';

export const digest=value=>replayDigest(JSON.stringify(value));
export function survey(){
  const junctions=[[-143,0,-11],[0,0,7],[159,16,15],[197,40,169],[19,-18,-146]];
  const paths=[[0,1],[1,2],[2,3],[1,4]];
  const basin=(x,depth)=>({minX:x-56,maxX:x+56,minZ:7-56,maxZ:7+56,
    bottom:court.floor+depth,direction:[0,1,0]});
  return {junctions,paths,fluids:[basin(-36,82),basin(36,138)]};
}

const types=['shelf','landing'];
const laneWidths=[11,34,23,28];
const emptySpace=()=>({places:[],signature:'studio-survey',space:{minX:-300,width:300,minZ:-300,maxZ:300,plates:[],solids:[]}});
export function ground(docs){
  const parts=docs.flatMap(doc=>expandWorkshopParts(doc));
  return composeWorkshop(emptySpace(),parts,null,[],digest(docs));
}

// Use the same New plate, Place piece and Resize operations as Workshop.
// Only the active trial document is staged. No authored storage is passed in.
function stage(prior,id){
  let raw=prior?JSON.stringify({version:1,active:id,documents:[{document:prior,authoredTurns:true,revision:0}]}):null;
  const check=k=>{if(k!==workshopStorageKey)throw Error('Outside the trial plate.');};
  let n=0;
  return createWorkshop({storage:{
    getItem(k){check(k);return raw;},
    setItem(k,v){check(k);raw=v;}
  },makeId:kind=>id+'-'+kind+'-'+(++n)});
}

function continuation(world,index){
  const start=world.plan.paths[index][0];
  const previous=world.links.find((link,i)=>world.plan.paths[i][1]===start&&link.document);
  const run=previous?.run??0;
  const special=run>=world.repeatAfter;
  return {previous:previous?.document.id??null,original:types[0],source:types[Number(special)],
    options:types,direction:'east',run:special?1:run+1,special};
}

export function proposal(world,index,edit=false){
  const link=world.links[index],pair=world.plan.paths[index];
  if(!link||!!link.document!==edit||(!edit&&index!==world.links.findIndex(l=>!l.document)))
    throw Error('Select the next connection or an existing plate.');
  const [a,b]=pair.map(i=>world.plan.junctions[i]);
  const [dx,dy,dz]=b.map((v,i)=>v-a[i]);
  const alongX=Math.abs(dx)>=Math.abs(dz),cross=alongX?2:0;
  const placed=alongX?(dx>0?'east':'west'):(dz>0?'south':'north');
  const attempt=link.notes.filter(note=>note.operation==='place').length;
  const id='survey-'+index;
  const origin=edit?link.source:continuation(world,index);
  const seed=parseInt(digest([world.seed,index,origin.previous,origin.source]).slice(0,8),16);
  const margin=laneWidths[(seed+attempt)%laneWidths.length]+(origin.special?16:0);
  const shop=stage(link.document,id);
  if(edit){
    const {placements,items}=shop.document;
    const size=items[0].parts[0].size.slice();
    size[cross]+=16;
    shop.resize([placements[0].id],size);
  }else{
    const size=[Math.abs(dx),12,Math.abs(dz)];
    size[cross]+=2*margin;
    const rise=alongX?[Math.sign(dx)*dy,0]:[0,Math.sign(dz)*dy];
    const pose={x:Math.min(a[0],b[0])-(alongX?0:margin),z:Math.min(a[2],b[2])-(alongX?margin:0),
      y:(alongX?dx:dz)>0?a[1]:b[1],turn:0};
    const form=dy?'ramp':'box';
    const color=origin.special?0x79c8e5:origin.run>1?0xe8ae48:0x64b79f;
    const part={asset:'shape/'+form,...shapeDefaults[form],x:0,y:0,z:0,turn:0,size,color,...(dy?{rise}:{})};
    const label=placed+' '+(origin.special?'landing':dy>0?'rise':dy<0?'descent':'bank');
    shop.newPlate(label[0].toUpperCase()+label.slice(1),id);
    shop.place({name:origin.source,parts:[part]},pose);
  }
  const document=shop.document;
  const [plate]=ground([document]).space.plates;
  const joins=p=>plateContains(plate,p[0],p[2])&&
    plateFloorAtFixed(plate,p[0]*PLATE_SCALE,p[2]*PLATE_SCALE,PLATE_SCALE)===(court.floor-p[1])*PLATE_SCALE;
  const size=document.items[0].parts[0].size;
  const clearance=Math.min(...[a,b].flatMap(p=>alongX?
    [p[2]-plate.minZ,plate.maxZ-p[2]]:[p[0]-plate.minX,plate.maxX-p[0]]));
  const failure=!joins(a)||!joins(b)?'An endpoint misses its surveyed join.':
    clearance<court.radius?'A shoulder is narrower than the sphere radius.':
    size[cross]>128?'This span would exceed the corridor width.':
    Math.abs(dy)*2>Math.max(Math.abs(dx),Math.abs(dz))?'The grade is too steep.':'';
  const reason=failure||[edit?'Wider shoulder with both joins intact.':'Both joins and shoulder clear.',
    origin.special?'Landing follows the authored repeat limit.':''].filter(Boolean).join(' ');
  const facts={operation:edit?'resize':'place',index,source:origin,placed,seed,attempt:edit?link.edits:attempt,
    from:a,to:b,clearance,size,valid:!failure,reason};
  return {document,facts,identity:digest([world.id,world.serial,facts,document])};
}
