// Use the title's own Three build, Workshop mesh compiler and Locus labels.
// This scene has no controls. The one existing command board owns all input.
import {buildWorkshopMeshes} from './workshop-geometry.js';
import {court} from './arcade-court.js';
import {locusText} from './locus-canvas.js';
import {cellsAt} from './brief-preview.js';

export function createBriefStage(T,doc,fork){
  const stage=new T.Scene(),resources=new Set(),items=new Map();
  const own=item=>{resources.add(item);return item;};
  const camera=new T.OrthographicCamera(-356,356,224,-224,1,2600);
  camera.position.set(320,480,680);camera.lookAt(320,-court.floor,224);camera.updateMatrixWorld();
  stage.background=new T.Color(0x172531);
  stage.add(new T.HemisphereLight(0xffffff,0x72899a,.99));
  const sun=new T.DirectionalLight(0xfff4e1,.85);sun.position.set(-200,520,340);stage.add(sun);
  const add=(parent,parts)=>buildWorkshopMeshes(T,parent,own,{workshopParts:parts,places:[]},[],doc);
  add(stage,fork.map.worldLayout.workshopParts);
  function tag(text,x,y,z){
    const surface=doc.createElement('canvas');surface.width=300;surface.height=58;
    const paint=surface.getContext('2d');
    if(!paint)return null;
    paint.fillStyle='#112536';paint.fillRect(0,0,300,58);
    paint.fillStyle='#fff5d7';paint.font='600 32px "Locus Text"';paint.textAlign='center';paint.textBaseline='middle';
    locusText.fill(paint,text,150,29);
    const texture=own(new T.CanvasTexture(surface));texture.magFilter=T.LinearFilter;
    const label=new T.Sprite(own(new T.SpriteMaterial({map:texture,depthTest:false,depthWrite:false})));
    label.position.set(x,y,z);label.scale.set(104,20,1);label.renderOrder=3;stage.add(label);return label;
  }
  for(const item of fork.plan.placements){
    const [x,z]=cellsAt[item.cell],group=new T.Group();
    add(group,fork.parts.filter(p=>p.placement===item.id));stage.add(group);
    const label=tag(item.id+' '+item.blocks,x,-court.floor+42,z-12);
    items.set(item.id,{group,label,x,z});
  }
  tag('VAN',320,-court.floor+18,426);
  const player=new T.Mesh(own(new T.SphereGeometry(12,16,12)),own(new T.MeshStandardMaterial({color:0xff795b})));
  stage.add(player);
  const ring=new T.Mesh(own(new T.RingGeometry(15,18,32)),own(new T.MeshBasicMaterial({color:0xffe1a5,side:T.DoubleSide})));
  ring.rotation.x=-Math.PI/2;stage.add(ring);
  function draw(state){
    const {actor}=state;
    player.position.set(actor.x,12-actor.y,actor.z);ring.position.set(actor.x,.8-actor.y,actor.z);
    for(const [id,{group,label,x,z}] of items){
      const hand=state.hand.indexOf(id),cargo=state.trunk.indexOf(id);
      if(label)label.visible=state.floor.includes(id);
      if(hand>=0)group.position.set(actor.x-x+hand*13,27-actor.y+court.floor,actor.z-z);
      else if(cargo>=0)group.position.set(272-x+(cargo%3)*22,32,370-z+Math.floor(cargo/3)*22);
      else if(id==='passenger'&&state.seats)group.position.set(355-x,51,383-z);
      else group.position.set(0,0,0);
    }
    stage.updateMatrixWorld();
  }
  function close(){stage.clear();for(const item of resources)item.dispose();resources.clear();}
  return {stage,camera,player,draw,close};
}

export function mountBriefView(browser,fork,content){
  const doc=browser.document,T=browser.THREE;
  const canvas=doc.createElement('canvas'),status=doc.createElement('p'),ledger=doc.createElement('p');
  canvas.setAttribute('aria-label','Workshop preview. The orange sphere is you. Forward goes up the plate.');
  canvas.style.cssText='display:block;width:min(100%,712px);height:auto;max-height:clamp(110px,calc(48vh - 9rem),410px);object-fit:contain';
  let scene,renderer,gl;
  // The main World keeps its own renderer while this visit is parked.
  // A new visit must not retain the previous preview's canvas or GPU context.
  function releaseSurface(){
    const current=renderer,context=gl;
    renderer=gl=null;
    try{current?.dispose();}
    finally{
      if(current)current.forceContextLoss();
      else context?.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.width=canvas.height=1;
      canvas.remove();
    }
  }
  try{
    if(T)scene=createBriefStage(T,doc,fork);
    const options={antialias:true,preserveDrawingBuffer:false};
    if(scene)gl=canvas.getContext('webgl2',options)??canvas.getContext('webgl',options);
    if(gl){
      renderer=new T.WebGLRenderer({canvas,context:gl,...options});
      renderer.setSize(712,448,false);
    }
  }catch{releaseSurface();}
  content.append(status);
  if(renderer)content.append(canvas);
  content.append(ledger);
  const p=fork.plan;
  function draw(s){
    scene?.draw(s);
    if(renderer){
      if(gl.isContextLost())releaseSurface();
      else try{renderer.render(scene.stage,scene.camera);}catch{releaseSurface();}
    }
    status.textContent=(s.phase==='complete'?(s.result.passed?'Success':'Incomplete'):s.remaining+' s')+
      ' · '+s.message+'\nHand '+s.load+'/'+p.carry+' '+s.hand.join(', ')+' · Trunk '+s.used+'/'+p.trunk+' '+s.trunk.join(', ')+
      ' · Seats '+s.seats+'/'+p.seats;
    const goods=p.placements.filter(row=>s.floor.includes(row.id))
      .map(row=>row.id+' '+row.blocks+' at '+cellsAt[row.cell].join(', '));
    ledger.textContent=(renderer?'':'Coordinate view · ')+'X '+Math.round(s.actor.x)+' · Z '+Math.round(s.actor.z)+
      ' · Near '+(s.near||'nothing')+' · Van 320, 320\n'+goods.join(' · ');
  }
  function close(){
    try{scene?.close();}
    finally{scene=null;releaseSurface();}
  }
  return {draw,close};
}
