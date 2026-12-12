import {locusReading} from './locus-canvas.js';
import {sectorMotion} from './peer-sector.js';
import {actorInks} from './actor-inks.js';
import {arcadeColors,arcadeFinish,mixSwatches,swatchCss} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';

// Only acknowledged actors enter the named-seat view. A strawman is the
// gateway's sampled representative for a player in another race band.
export function sessionActorViews(frame,roster,mapPose,localTick=frame.tick) {
  const peopleLimit=99,botLimit=1000;
  // The received array is already in presentation order. Reserve one
  // extra slot for the optional autopilot and compact rejected poses.
  const room=frame.app.room, actors=new Array(Array.isArray(roster)?roster.length+1:0);
  let count=0,botCount=0;
  for (const peer of roster) {
    const pose=mapPose(room,peer);
    if(!pose)continue;
    const actor={...pose};
    actor.id=peer.id;actor.name=peer.name;actor.color=peer.color;actor.character=peer.character;
    if(frame.peerView?.version===2)actor.liveSeat=true;
    if(peer.sector){
      actor.wireCoarse=true;
      actor.farMotion=sectorMotion(peer,pose,mapPose,localTick,frame.population?.tick??frame.tick);
    }
    actor.kind=peer.strawman?'strawman':peer.kind==='bot' || peer.bot===true?'bot':'player';
    actor.rank=peer.rank;actor.band=peer.band;actor.parkedIn=peer.parkedIn;actor.plateId=peer.plateId;
    actors[count++]=actor;
    if(actor.kind==='bot')botCount++;
  }
  if (room==='world' && frame.bot && [frame.bot.x,frame.bot.y,frame.bot.z].every(Number.isFinite)) {
    actors[count++]={...mapPose(room,frame.bot),id:'world:autopilot',name:'Strawman bot',kind:'bot',
      color:frame.bot.color,character:frame.bot.character};
    botCount++;
  }
  actors.length=count;
  if(room!=='world' || count<=peopleLimit)return actors;
  const origin=mapPose(room,frame.actor);
  const peopleCount=count-botCount;
  if(peopleCount<=peopleLimit && botCount<=botLimit)return actors;

  // Exceeding either cap ranks both groups. Compute distances once.
  // Stable index sorts preserve the receipt order of tied IDs without
  // attaching temporary fields to displayed actors.
  const distances=new Array(count),people=new Array(peopleCount),bots=new Array(botCount);
  let p=0,b=0;
  for(let i=0;i<count;i++){
    const actor=actors[i];
    distances[i]=(actor.x-origin.x)**2+(actor.y-origin.y)**2+(actor.z-origin.z)**2;
    if(actor.kind==='bot')bots[b++]=i;
    else people[p++]=i;
  }
  const nearby=(a,b)=>distances[a]-distances[b]||String(actors[a].id).localeCompare(String(actors[b].id));
  people.sort(nearby);bots.sort(nearby);
  const pCount=Math.min(peopleLimit,peopleCount),bCount=Math.min(botLimit,botCount);
  const selected=new Array(pCount+bCount);
  for(let i=0;i<pCount;i++)selected[i]=actors[people[i]];
  for(let i=0;i<bCount;i++)selected[pCount+i]=actors[bots[i]];
  return selected;
}

function nameplate(peer) {
  if (!peer.name) return '';
  const rank=Number.isInteger(peer.rank)?'#'+peer.rank+' ':'';
  if (peer.kind==='strawman') return rank+peer.name+' · '+peer.band+' strawman';
  if (peer.parkedIn) return peer.name+' · Parked';
  return rank+peer.name;
}

export function createSessionBadges(T,doc) {
  const entries=new Map(), point=new T.Vector3(), visible=[], placed=[];
  const vanilla=getArcadeLook()==='vanilla';
  const badgeGlow=color=>swatchCss(mixSwatches(color,arcadeColors.wire,.48));
  const glass=vanilla?'rgba(10,26,29,.88)':swatchCss(arcadeFinish(arcadeColors.blue).shadow)+'dd';
  const palette=vanilla?{player:'#f4c695',strawman:'#cfb3ee',bot:'#aabac1',ghost:'#9edbe2',approximation:'#b6b2c6'}:{player:badgeGlow(actorInks.player),strawman:badgeGlow(actorInks.localPeople),
    bot:badgeGlow(actorInks.localBots),ghost:badgeGlow(actorInks.ghost),approximation:badgeGlow(actorInks.localRegion)};
  // A seat keeps its sprite for layer tracking. Only the eight names that can
  // survive projection and overlap need a 512 × 64 painted surface.
  const limit=8,panels=[];
  let hidden;
  function panel(){
    const canvas=doc.createElement('canvas');
    canvas.width=512;canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.font='600 27px monospace';
    ctx.textAlign='center';ctx.textBaseline='middle';
    const material=new T.SpriteMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,alphaTest:.03});
    const slot={ctx,material,owner:null};
    panels.push(slot);
    return slot;
  }
  function show(entry){
    let slot=entry.slot;
    if(!slot){
      // Selection is complete. Retain every returning label, including
      // winners later in sort order, before reassigning a hidden surface.
      slot=panels.find(p=>!p.owner) || panels.find(p=>!p.owner.sprite.visible) || panel();
      if(slot.owner){
        slot.owner.sprite.material=hidden;
        slot.owner.slot=null;
      }
      slot.owner=entry;
      entry.slot=slot;
      entry.sprite.material=slot.material;
    }else if(!entry.dirty)return;
    const {ctx}=slot;
    ctx.clearRect(0,0,512,64);
    ctx.fillStyle=glass;ctx.fillRect((512-entry.width)/2,9,entry.width,46);
    // Retain the established selection and glass widths. Fit the bitmap
    // inside that space and let the shared reader shape complex scripts.
    const space=entry.width-18;
    const limit=locusReading.width(ctx,entry.text)>space?Math.min(490,space):490;
    ctx.fillStyle=entry.color;locusReading.fill(ctx,entry.text,256,32,limit);
    slot.material.map.needsUpdate=true;
    entry.dirty=false;
  }
  function remove(body) {
    const entry=entries.get(body);
    if(!entry)return;
    body.remove(entry.sprite);
    if(entry.slot)entry.slot.owner=null;
    entries.delete(body);
    if(!entries.size){
      for(const {material} of panels){material.map.dispose();material.dispose();}
      panels.length=0;
      hidden.dispose();hidden=null;
    }
  }
  function update(body,peer) {
    const text=nameplate(peer), color=palette[peer.kind] || palette.player;
    if (!text) {remove(body);return;}
    let entry=entries.get(body);
    if (entry && entry.text===text && entry.color===color) return;
    if (!entry) {
      hidden??=new T.SpriteMaterial({transparent:true,depthWrite:false,alphaTest:.03});
      const sprite=new T.Sprite(hidden);
      sprite.visible=false;
      sprite.position.y=46;
      sprite.layers.mask=body.layers.mask;
      sprite.userData.peerLabel=true;
      body.add(sprite);
      entry={sprite,body,slot:null};
      entries.set(body,entry);
    }
    entry.sprite.scale.set(128,16,1);
    Object.assign(entry,{text,color,width:0,dirty:true,priority:peer.kind==='ghost'?0:peer.kind==='player'?1:2});
  }
  function frame(camera) {
    if(!entries.size)return;
    const perspective=camera.projectionMatrix.elements;
    for(const e of entries.values()) {
      e.sprite.visible=false;
      // Layer zero is the live middle field; three is the close field.
      if (!e.body.visible || e.body.userData.plateOccupant?.far || !(e.body.layers.mask & 9)) continue;
      point.copy(e.body.position);
      point.y+=e.sprite.position.y;
      const depth=point.distanceTo(camera.position);
      point.project(camera);
      if (point.z< -1 || point.z>1 || Math.abs(point.x)>1 || Math.abs(point.y)>1) continue;
      e.onX=point.x;e.onY=point.y;e.distance=depth;
      visible.push(e);
    }
    visible.sort((a,b)=>a.priority-b.priority || a.distance-b.distance);
    for (const e of visible) {
      if(!e.width){
        const {ctx}=panels[0] || panel();
        e.width=Math.min(512,Math.ceil(ctx.measureText(e.text).width)+18);
      }
      e.halfX=64*(e.width/512)*perspective[0]/Math.max(1,e.distance);
      e.halfY=8*perspective[5]/Math.max(1,e.distance);
      if (placed.some(p=>Math.abs(e.onX-p.onX)<e.halfX+p.halfX+.012 &&
        Math.abs(e.onY-p.onY)<e.halfY+p.halfY+.012)) continue;
      e.sprite.visible=true;placed.push(e);
      if (placed.length===limit) break;
    }
    for(const e of placed)show(e);
    visible.length=placed.length=0;
  }
  function allocations(visit){for(const {material} of panels)visit.texture(material.map);}
  function clear() { for(const body of entries.keys()) remove(body); }
  return {update,remove,frame,clear,allocations};
}
