import {createArcadeTourPlayback} from './card-tour-playback.js';
import {peerTint} from './gravy-avatar.js';
import {sharedGameStart} from './arcade-court.js?v=void-20261202-1';

// The card cabinet and its pocket counterpart both open World 1-1. The
// original tour visits the west card station and two approaches to the east
// station. Interpolate its saved walk between those physical cabinet aisles.
function interpolate(value,anchors){
  if(value<=anchors[0][0])return anchors[0][1];
  for(let i=1;i<anchors.length;i++){
    const [end,b]=anchors[i],[start,a]=anchors[i-1];
    if(value<=end)return a+(b-a)*(value-start)/(end-start);
  }
  return anchors.at(-1)[1];
}
export function projectTourActors(snapshot,west,east){
  if(!snapshot || !west || !east)return [];
  const px=(device,offset)=>device.x+device.normalX*offset;
  const xAxis=[[-8000,px(west,28)],[-6000,px(west,48)],[0,sharedGameStart.x],
    [3500,px(east,56)],[6500,px(east,38)],[8000,px(east,24)]];
  const zAxis=[[-10000,west.z+26],[-6200,west.z],[-4850,east.z-24],[3000,sharedGameStart.z],[6000,sharedGameStart.z-34]];
  const result=[];
  for(const e of snapshot.entities??[]){
    const {x,z,yaw}=e.pose??{};
    if(!['a','b'].includes(e.seat) || ![x,z,yaw].every(v=>v!=null && Number.isFinite(Number(v))))continue;
    const angle=Number(yaw)*Math.PI/128;
    result.push({id:e.id,seat:e.seat,name:'Bot '+e.seat.toUpperCase(),kind:'bot',bot:true,
      approximate:true,ordinal:e.seat==='a'?0:1,x:interpolate(Number(x),xAxis),z:interpolate(Number(z),zAxis),y:west.y,
      lookX:Math.round(Math.sin(angle)*1024),lookZ:Math.round(Math.cos(angle)*1024),grounded:true});
  }
  return result;
}

export function courtyardTourView({devices,park,unpark,exit,panel}){
  const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
  const button=(text,action)=>{
    const b=element('button',text);b.type='button';b.className='panel-option';b.onclick=action;return b;
  };
  const west=devices.get('backup-strats-card'),east=devices.get('backup-strats-pocket');
  const root=element('section'),choose=element('div'),watch=element('div'),message=element('p');
  const label=element('label','Starting point '),source=element('select');
  label.append(source);message.setAttribute('role','status');choose.append(label);
  const status=element('p'),counts=element('span'),actions=element('div'),style=element('style');
  style.textContent=`
    #panel[data-courtyard-tour]{inset:auto .5rem max(.5rem,env(safe-area-inset-bottom)) .5rem;
      margin:0 auto;width:min(44rem,calc(100vw - 1rem));box-sizing:border-box;max-height:38dvh;padding:.65rem 1rem}
    #panel[data-courtyard-tour]::backdrop{background:transparent}
    #panel[data-courtyard-tour] header{margin:0 0 .25rem}
    #panel[data-courtyard-tour] h2{font-size:1rem}
    #panel[data-courtyard-tour] .panel-kicker{display:none}
    #panel[data-courtyard-tour] #panel-body p{margin:0 0 .25rem;font-size:.84rem}
    #panel[data-courtyard-tour] .tour-actions{display:flex;flex-wrap:wrap;gap:.3rem;align-items:center}
    #panel[data-courtyard-tour] .tour-actions button{width:auto;padding:.35rem .6rem;font-size:.85rem}
    #panel[data-courtyard-tour] .tour-counts{font-size:.8rem}
  `;
  let following='a',snapshot=null,actors=[],engaged=false,closed=false,request=0;
  const playback=createArcadeTourPlayback(next=>{
    if(closed || !engaged)return;
    update(next??playback.read());
  });
  if(playback.hasSave())source.add(new Option('Resume saved tour','resume'));
  source.add(new Option('Fresh tour','fresh'));source.add(new Option('Original 28-frame replay','original-28'));
  source.add(new Option('Continued 32-frame replay','continued-32'));
  const follow=button('Watch Bot B',()=>{
    following=following==='a'?'b':'a';update(snapshot);
  });
  const pause=button('Pause',async()=>{
    if(!snapshot)return;
    try {
      if(snapshot.status==='paused')await playback.resume();else await playback.pause();
      if(!closed)update(playback.read());
    }catch(error){if(!closed)message.textContent=error.message;}
  });
  actions.className='tour-actions';counts.className='tour-counts';
  actions.append(follow,pause,button('Return to courtyard',exit),counts);
  watch.append(status,actions);watch.hidden=true;
  const start=button('Watch tour',async()=>{
    if(engaged || closed)return;
    const token=++request;start.disabled=true;engaged=true;park();
    message.textContent='Opening the local tour…';
    try {
      const initial=await playback.start(source.value);if(closed || token!==request)return;
      choose.hidden=true;watch.hidden=false;panel.dataset.courtyardTour='';
      message.textContent='';update(initial??playback.read());pause.focus({preventScroll:true});
    }catch(error){
      if(closed || token!==request)return;
      engaged=false;start.disabled=false;unpark();message.textContent=error.message||'The tour could not open.';
    }
  });
  choose.append(start);root.append(style,message,choose,watch);
  function update(next){
    if(!next)return;
    snapshot=next;actors=projectTourActors(next,west,east);
    const text=(e)=>'Bot '+e.seat.toUpperCase()+' · '+(e.game==='backup-strats'?'Cards':'World 1-1')+' · '+e.status;
    const line=next.entities.map(text).join('     /     ');
    if(status.textContent!==line)status.textContent=line;
    const progress='Cards revision '+next.cardRevision+' · World 1-1 frame '+next.platformerTick;
    if(counts.textContent!==progress)counts.textContent=progress;
    const watchLabel=following==='a'?'Watch Bot B':'Watch Bot A';
    if(follow.textContent!==watchLabel)follow.textContent=watchLabel;
    const pauseLabel=next.status==='paused'?'Resume':next.status==='ended'?'Tour ended':'Pause';
    pause.disabled=next.status==='ended';if(pause.textContent!==pauseLabel)pause.textContent=pauseLabel;
    if(next.error)message.textContent=next.error;
  }
  return {root,get active(){return engaged;},
    view(local){
      const focus=actors.find(a=>a.seat===following);if(!engaged || !focus)return local;
      const parked={...local.actor,id:'tour-parked-player',kind:'parked'};
      return {...local,actor:{...local.actor,...focus,color:peerTint(focus)},peers:[...(local.peers??[]),parked,...actors.filter(a=>a!==focus)]};
    },
    close(){
      if(closed)return;closed=true;request++;delete panel.dataset.courtyardTour;
      if(engaged){engaged=false;playback.close();unpark();}
      actors=[];snapshot=null;
    }};
}
