import {locusReading as locusText} from './locus-canvas.js';
import {court} from './arcade-court.js';
import {AXIOM_FLOOR,axiomWorldArrival} from './starting-district.js';
export {axiomWorldArrival};
import {arcadeColors,arcadeFinish,swatchCss} from './arcade-palette.js';

export const AXIOM_WORLD_PAGE_SIZE=6;
const prefix='axiom-world/';
const center=axiomWorldArrival.x,front=axiomWorldArrival.z-29;
const home={id:prefix+'home',x:center,z:front};
const previous={id:prefix+'previous',x:center-95,z:front};
const next={id:prefix+'next',x:center+95,z:front};
const slots=Array.from({length:AXIOM_WORLD_PAGE_SIZE},(_,index)=>({
  id:prefix+'slot/'+index,x:center-91+91*(index%3),z:front-169+85*Math.floor(index/3)
}));

let title='Categories',items=[],page=0,revision=0;
const pageCount=()=>Math.max(1,Math.ceil(items.length/AXIOM_WORLD_PAGE_SIZE));
const clampPage=index=>Math.max(0,Math.min(pageCount()-1,Number.isSafeInteger(index)?index:0));
export function setAxiomWorldPage(view){
  const sameTitle=title===view.title;
  title=view.title;
  items=view.items;
  page=clampPage(view.page??(sameTitle?page:0));
  revision++;
}
export function axiomWorldPage(){
  const offset=page*AXIOM_WORLD_PAGE_SIZE;
  return {title,page,pages:pageCount(),items:items.slice(offset,offset+AXIOM_WORLD_PAGE_SIZE)};
}
function itemAt(index){
  return items[page*AXIOM_WORLD_PAGE_SIZE+index];
}
export function axiomWorldPrompt(id){
  if(id===home.id)return 'Open Axiom Gauge';
  if(id===previous.id)return 'Previous Gauge page';
  if(id===next.id)return 'Next Gauge page';
  const index=slots.findIndex(slot=>slot.id===id);
  return index>=0 && itemAt(index)?'Open '+itemAt(index).label:'Open Axiom Gauge';
}
export function activateAxiomWorld(id){
  if(id===home.id)return {type:'home'};
  if(id===previous.id||id===next.id){
    const target=clampPage(page+(id===next.id?1:-1));
    if(target!==page){page=target;revision++;}
    return {type:'page'};
  }
  const index=slots.findIndex(slot=>slot.id===id);
  const row=index>=0 && itemAt(index);
  return row?{type:'entry',id:row.id}:null;
}
export function nearbyAxiomWorld(actor){
  if(!actor || Math.abs(actor.y-court.floor)>38)return null;
  let nearest=null,distance=38;
  function consider(station){
    const delta=Math.hypot(actor.x-station.x,actor.z-station.z);
    if(delta<distance){nearest=station.id;distance=delta;}
  }
  consider(home);
  if(page>0)consider(previous);
  if(page+1<pageCount())consider(next);
  slots.forEach((station,index)=>{if(itemAt(index))consider(station);});
  return nearest;
}

const colors={
  category:arcadeColors.cyan,review:arcadeColors.blue,score:arcadeColors.yellow,contribution:arcadeColors.green
};
const textSegments=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function fitLine(context,text,width){
  if(locusText.width(context,text)<=width)return text;
  const segments=textSegments?Array.from(textSegments.segment(text),row=>row.segment):Array.from(text);
  let low=0,high=segments.length;
  while(low<high){
    const middle=Math.ceil((low+high)/2);
    if(locusText.width(context,segments.slice(0,middle).join('')+'…')<=width)low=middle;
    else high=middle-1;
  }
  return segments.slice(0,low).join('')+'…';
}

// The only geometry allocated for a catalogue of any size is the mounted page.
// Both renderers pick the same landmark IDs on the east hall floor.
export function buildAxiomWorld(T,stage,own,doc){
  const jewel=own(new T.OctahedronGeometry(10,0));
  const base=own(new T.CylinderGeometry(7,14,7,6));
  const footMaterial=own(new T.MeshBasicMaterial({color:arcadeFinish(arcadeColors.blue).dark}));
  function mount(station,isTitle=false){
    const bodyMaterial=own(new T.MeshBasicMaterial());
    const body=new T.Mesh(jewel,bodyMaterial);
    const foot=new T.Mesh(base,footMaterial);
    body.position.set(station.x,-court.floor+16,station.z);
    foot.position.set(station.x,-court.floor+3.5,station.z);
    const canvas=doc.createElement('canvas');
    canvas.width=320;canvas.height=88;
    const context=canvas.getContext('2d');
    const texture=own(new T.CanvasTexture(canvas));
    texture.minFilter=T.LinearFilter;texture.magFilter=T.NearestFilter;texture.generateMipmaps=false;
    const label=new T.Sprite(own(new T.SpriteMaterial({map:texture})));
    label.position.set(station.x,-court.floor+(isTitle?55:42),station.z);
    label.scale.set(80,22,1);
    label.userData.hitUv=[0,1,0,1];
    for(const object of [body,foot,label]){
      object.userData.landmarkId=station.id;
      object.userData.plateId=AXIOM_FLOOR.id;
      object.userData.axiomDisplay=true;
      stage.add(object);
    }
    return row=>{
      label.visible=body.visible=foot.visible=Boolean(row);
      if(!row)return;
      const color=Object.hasOwn(colors,row.kind)?colors[row.kind]:arcadeColors.purple;
      const finish=arcadeFinish(color);
      bodyMaterial.color.setHex(finish.accent);
      context.fillStyle=swatchCss(finish.shadow);context.fillRect(0,0,320,88);
      context.fillStyle=swatchCss(finish.accent);context.fillRect(0,0,5,88);
      context.textBaseline='middle';context.fillStyle='#fff';context.font='600 27px sans-serif';
      locusText.fill(context,fitLine(context,String(row.label),296),12,26);
      context.fillStyle=swatchCss(finish.shine);context.font='21px sans-serif';
      locusText.fill(context,fitLine(context,String(row.value??row.kind??''),296),12,63);
      texture.needsUpdate=true;
    };
  }
  const main=mount(home,true),back=mount(previous),forward=mount(next),cards=slots.map(station=>mount(station));
  let painted=-1;
  function update(){
    if(painted===revision)return;
    painted=revision;
    const pages=pageCount(),position=pages>1?' · '+(page+1)+'/'+pages:'';
    main({label:'Axiom Gauge',value:title+position,kind:'category'});
    back(page>0?{label:'Previous',value:'Page '+page,kind:'category'}:null);
    forward(page+1<pages?{label:'Next',value:'Page '+(page+2),kind:'category'}:null);
    cards.forEach((write,index)=>write(itemAt(index)));
  }
  update();
  return update;
}
