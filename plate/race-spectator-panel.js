import {locusReading as locusText} from './locus-canvas.js';
import {arcadeColors,arcadeFinish,sceneColors,swatchCss} from './arcade-palette.js';
import {actorInks} from './actor-inks.js';
import {getArcadeLook} from './arcade-look.js';
import {createRaceViewer} from './race-viewer.js';
import {RAT_RACE_GATES} from './activities-world.js';

const start={x:0,z:0},finishGate=RAT_RACE_GATES.at(-1);
const landmarks={start,finish:{x:finishGate[0]*1000,z:finishGate[1]*1000}};
const vanilla=getArcadeLook()==='vanilla',cyan=arcadeFinish(arcadeColors.cyan),blue=arcadeFinish(arcadeColors.blue);
const tints=vanilla?{front:'#f7bb88',middle:'#cfb3ee',back:'#9bdaca'}:
  {front:swatchCss(actorInks.shot),middle:swatchCss(actorInks.ghost),back:swatchCss(actorInks.drop)};
const localRacerInk=swatchCss(actorInks.player);
const ink={sky:vanilla?'#263f4a':swatchCss(sceneColors.skyUpper),ground:vanilla?'#20393a':swatchCss(blue.dark),
  grid:vanilla?'#36504f':swatchCss(blue.enamel),lane:vanilla?'#61867a':swatchCss(cyan.accent),
  rear:vanilla?'#66859a':swatchCss(cyan.edge),front:vanilla?'#a2c6d6':swatchCss(cyan.shine),
  start:vanilla?'#93dfc1':swatchCss(actorInks.drop),finish:vanilla?'#f6cd85':swatchCss(actorInks.coin),
  outline:vanilla?'#193039':swatchCss(blue.shadow),eye:vanilla?'#172d34':swatchCss(blue.shadow)
};

export function localRaceSnapshot(racer) {
  if(racer?.registered===true){
    const {landmarks:course,racers}=racer;
    const point=p=>Number.isSafeInteger(p?.x) && Number.isSafeInteger(p?.y) && Number.isSafeInteger(p?.z);
    if(!point(course?.start) || !point(course?.finish) || !Array.isArray(course.gates) ||
       course.gates.length!==RAT_RACE_GATES.length || !Array.isArray(racers))return null;
    for(const gate of course.gates)if(!point(gate))return null;
    return {version:1,room:'rat',pollAfterMs:1000,registered:true,landmarks:course,population:racers.length,racers};
  }
  return {version:1,room:'rat',pollAfterMs:1000,landmarks,population:racer?1:0,racers:racer?[racer]:[]};
}

// Same start-side and elevated finish viewpoints as the original Jungle trial.
function drawTrack(canvas,view,local) {
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const width=Math.max(240,Math.round(canvas.clientWidth||480)),height=Math.round(width*.53);
  const ratio=Math.min(globalThis.devicePixelRatio||1,2);
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  const far=view.camera==='finish',course=view.frame?.landmarks??landmarks,mark=course[view.camera];
  // Preserve the two existing lenses. The local course uses signed world
  // millimetres, including height. Center the diagram before converting to metres.
  const registered=local && view.frame?.registered===true;
  const relative=p=>[(p.x-mark.x)/1000,(p.y-mark.y)/1000,(p.z-mark.z)/1000];
  const x=(registered?0:mark.x/1000)+(far?5.25:-5.2), z=(registered?0:mark.z/1000)+(far?9:-2.2), y=far?9:2.4;
  const sin=far?-.35:.8,cos=far?-Math.sqrt(1-sin*sin):.6;
  const tiltC=far?.85:.95,tiltS=Math.sqrt(1-tiltC*tiltC);
  const f=Math.min(width*(far?.82:1.15),height*(far?.9:1.27)), cy=height*(far?.49:.51);
  function camera([px,py,pz]) {
    const dx=px-x,dy=py-y,dz=pz-z,forward=dx*sin+dz*cos;
    return [dx*cos-dz*sin,dy*tiltC+forward*tiltS,forward*tiltC-dy*tiltS];
  }
  const project=p=>[width*.5+p[0]*f/p[2],cy-p[1]*f/p[2]];
  function line(a,b,color,size=1) {
    let p=camera(a),q=camera(b);
    if(p[2]<.3&&q[2]<.3)return;
    if(p[2]<.3||q[2]<.3){
      const h=(.3-p[2])/(q[2]-p[2]),clip=p.map((n,i)=>n+(q[i]-n)*h);
      if(p[2]<.3)p=clip;else q=clip;
    }
    ctx.beginPath();ctx.moveTo(...project(p));ctx.lineTo(...project(q));
    ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
  }
  ctx.fillStyle=ink.sky;ctx.fillRect(0,0,width,height);
  const horizon=Math.max(0,cy-f*tiltS/tiltC);
  ctx.fillStyle=ink.ground;ctx.fillRect(0,horizon,width,height-horizon);
  for(let i=-12;i<=24;i+=2){
    line([i,0,-10],[i,0,24],ink.grid);line([-12,0,i],[12,0,i],ink.grid);
  }
  // Only the original room has a straight, fourteen-metre lane.
  if(!registered)for(let pz=0;pz<14;pz+=1.7)for(const px of [-3.8,3.8])line([px,.035,pz],[px,.035,pz+.8],ink.lane,2);
  const scene=[];
  function at(position,paint){const p=camera(position);if(p[2]>.3)scene.push({depth:p[2],paint:()=>paint(project(p),p[2])});}
  const gates=[[-1.15,0],[-1.15,2.1],[-.62,2.65],[.62,2.65],[1.15,2.1],[1.15,0]];
  const positions=registered?course.gates.map(relative):RAT_RACE_GATES.map(([x,z])=>[x,0,z]);
  for(const [gx,gy,gz] of positions)at([gx,gy+1,gz],()=>{
    for(let i=0;i<gates.length;i++){
      const [dx,dy]=gates[i],point=[gx+dx,gy+dy,gz];line(point,[gx+dx,gy+dy,gz+.28],ink.rear);
      if(i===0)continue;
      const [ax,ay]=gates[i-1];
      line([gx+ax,gy+ay,gz+.28],[gx+dx,gy+dy,gz+.28],ink.rear);line([gx+ax,gy+ay,gz],point,ink.front,2);
    }
  });
  for(const [id,color] of [['start',ink.start],['finish',ink.finish]]){
    const p=course[id],[mx,my,mz]=registered?relative(p):[p.x/1000,0,p.z/1000];
    line([mx-3.8,my+.035,mz],[mx+3.8,my+.035,mz],color,2);
  }
  for(const racer of view.frame?.racers??[]){
    const [rx,ry,rz]=registered?relative(racer):[racer.x/1000,racer.y/1000,racer.z/1000];
    at([rx,ry+.46,rz],([px,py],depth)=>{
      const radius=Math.max(2,.46*f/depth),color=registered?localRacerInk:tints[racer.band];
      ctx.beginPath();ctx.arc(px,py,radius,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=ink.outline;ctx.stroke();
      ctx.fillStyle=ink.eye;ctx.fillRect(px-radius*.3,py-radius*.22,radius*.17,radius*.22);
      ctx.fillRect(px+radius*.13,py-radius*.22,radius*.17,radius*.22);
      const label=registered?racer.name:'#'+racer.rank+' '+racer.name;
      if(!label)return;
      ctx.font='bold 12px monospace';ctx.textAlign='center';ctx.lineWidth=3;locusText.stroke(ctx,label,px,py-radius-4);
      ctx.fillStyle=color;locusText.fill(ctx,label,px,py-radius-4);
    });
  }
  scene.sort((a,b)=>b.depth-a.depth).forEach(item=>item.paint());
}

export function raceSpectatorPanel({read,local,leave,browser=globalThis}) {
  const doc=browser.document;
  function element(tag,text){const el=doc.createElement(tag);if(text)el.textContent=text;return el;}
  function control(text,action){const el=element('button',text);el.type='button';el.className='panel-option';el.onclick=action;return el;}
  const root=element('section'),canvas=element('canvas'),status=element('p'),nav=element('div');
  root.className='race-spectator';
  canvas.setAttribute('role','img');status.setAttribute('role','status');
  const standings=element('details'),summary=element('summary',local?'Local standings':'Live standings');
  let rows=element('ol');
  standings.open=true;standings.append(summary,rows);
  const viewer=createRaceViewer(present,read,browser);
  const startButton=control('Start line',()=>viewer.selectCamera('start'));
  const finishButton=control('Finish line',()=>viewer.selectCamera('finish'));
  nav.className='transaction-nav';nav.append(startButton,finishButton,control('Leave spectator',leave));
  root.append(canvas,status,nav,standings);
  function present(view){
    if(!view)return;
    const isFinish=view.camera==='finish';
    startButton.setAttribute('aria-pressed',String(!isFinish));finishButton.setAttribute('aria-pressed',String(isFinish));
    canvas.setAttribute('aria-label',isFinish?'Rat Race finish line, elevated camera':'Rat Race start line, grid-side camera');
    const racers=view.frame?.racers??[];
    status.textContent=view.status==='loading'?'':view.status==='unavailable'?'Live race feed unavailable. Reconnecting.':
      local?(racers.length?'Local race on this device.':'No racers on this device. Choose a shared host to watch its race.'):
      racers.length?(racers.length===1?'1 racer on the track.':racers.length+' racers on the track.'):'No racers are on the track.';
    standings.hidden=!racers.length;
    // The registered local feed fills rank and band from array slots. Only show observed progress.
    const registered=local && view.frame?.registered===true;
    if(local && view.frame && (rows.tagName==='UL')!==registered){
      summary.textContent=registered?'Local racers':'Local standings';
      rows=element(registered?'ul':'ol');
      standings.replaceChildren(summary,rows);
    }
    for(const [i,r] of racers.entries()){
      const row=rows.children[i]??rows.appendChild(element('li'));
      const prefix=registered?(r.name?r.name+' · ':''):r.name+' · '+r.band+' pack · ';
      const text=prefix+'Gate '+r.gate+'/'+RAT_RACE_GATES.length;
      if(row.textContent!==text)row.textContent=text;
    }
    while(rows.children.length>racers.length)rows.lastElementChild.remove();
    drawTrack(canvas,view,local);
  }
  const visible=()=>viewer.visibilityChanged();
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(viewer.state)drawTrack(canvas,viewer.state,local)}):null;
  return {root,start(){viewer.start();resize?.observe(root);doc.addEventListener('visibilitychange',visible);startButton.focus();},
    stop(){doc.removeEventListener('visibilitychange',visible);resize?.disconnect();viewer.stop();}};
}
