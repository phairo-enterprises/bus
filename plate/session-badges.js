import {sectorMotion} from './peer-sector.js';
import {actorInks} from './actor-inks.js';
import {arcadeColors,arcadeFinish,mixSwatches,swatchCss} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';

// Only acknowledged actors enter the named-seat view. A strawman is the
// gateway's sampled representative for a player in another race band.
export function sessionActorViews(frame,roster,mapPose,localTick=frame.tick) {
  const room=frame.app.room, actors=[];
  for (const peer of roster) {
    const pose=mapPose(room,peer);
    if (pose) actors.push({...pose,id:peer.id,name:peer.name,color:peer.color,character:peer.character,
      ...(frame.peerView?.version===2?{liveSeat:true}:{}),
      ...(peer.sector?{wireCoarse:true,farMotion:sectorMotion(peer,pose,mapPose,localTick,frame.population?.tick??frame.tick)}:{}),
      kind:peer.strawman?'strawman':peer.kind==='bot' || peer.bot===true?'bot':'player',rank:peer.rank,band:peer.band,parkedIn:peer.parkedIn,plateId:peer.plateId});
  }
  if (room==='world' && frame.bot && [frame.bot.x,frame.bot.y,frame.bot.z].every(Number.isFinite)) {
    actors.push({...mapPose(room,frame.bot),id:'world:autopilot',name:'Strawman bot',kind:'bot',
      color:frame.bot.color,character:frame.bot.character});
  }
  if(room!=='world' || actors.length<=99)return actors;
  const origin=mapPose(room,frame.actor);
  const nearby=(a,b)=>distance(a)-distance(b) || String(a.id).localeCompare(String(b.id));
  const distance=p=>(p.x-origin.x)**2+(p.y-origin.y)**2+(p.z-origin.z)**2;
  const people=actors.filter(p=>p.kind!=='bot'),bots=actors.filter(p=>p.kind==='bot');
  if(people.length<=99 && bots.length<=1000)return actors;
  return [...people.sort(nearby).slice(0,99),...bots.sort(nearby).slice(0,1000)];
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
    ctx.fillStyle=entry.color;ctx.fillText(entry.text,256,32,490);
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
