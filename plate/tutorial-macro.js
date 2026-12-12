import {BASIS_SCALE, MOVEMENT_COMPONENTS, PLATE_HZ, PLATE_SCALE, compileMovement,
  spawnPlateBody, stepPlateBody} from './plate-movement.js';

const maxSteps=16,maxTicks=360;
const options=[
  ['left','Step left'],['right','Step right'],['forward','Step forward'],['backward','Step back'],
  ['wait','Wait'],['jump','Jump'],['dash','Dash without a direction'],
  ['dash-left','Dash left'],['dash-right','Dash right'],['dash-forward','Dash forward'],['dash-backward','Dash back'],
  ['teleport-left','Teleport left'],['teleport-right','Teleport right'],
  ['teleport-forward','Teleport forward'],['teleport-backward','Teleport back']
];
const labels=new Map(options);
const emote=[{action:'left',ticks:30},{action:'wait',ticks:12},{action:'right',ticks:30},{action:'jump',ticks:84}];
const drafts=new WeakMap();
const field={platforms:[[-100000,0,200000]],space:{
  minX:-100000,minZ:-100000,maxZ:100000,spawnZ:0,floor:0,radius:7,solids:[]
}};
const basis={rightX:BASIS_SCALE,rightZ:0};
const abilities={groundJump:true,groundDash:true,airJump:true,airDash:true};
const spawn=[0,0],maxX=100000*PLATE_SCALE;

// The authoring keyboard uses the same practice contract and drawing surface.
export function tutorialMacroRules(){
  return structuredClone({maxSteps,maxTicks,options,field,basis,abilities,spawn,maxX});
}
export {draw as drawTutorialMacro};
export function validateTutorialMacro(sequence){
  if(!Array.isArray(sequence)||sequence.length<1||sequence.length>maxSteps)
    throw new RangeError('Use 1 to '+maxSteps+' steps.');
  for(const [index,step] of sequence.entries()){
    if(!labels.has(step?.action)||!Number.isSafeInteger(step.ticks)||step.ticks<1||step.ticks>maxTicks)
      throw new RangeError('Step '+(index+1)+' needs an action and 1 to '+maxTicks+' whole ticks.');
  }
}

// A step holds an ordinary input. Jump/dash fire on the rising edge.
// A directed teleport explicitly emits one pulse and releases the direction.
export function recordTutorialMacro(sequence,source='gravy'){
  validateTutorialMacro(sequence);
  const component=typeof source==='string'?MOVEMENT_COMPONENTS[source]:source;
  const plan=compileMovement(component?.id==='gravy' && component?.script ? component : MOVEMENT_COMPONENTS.gravy);
  const body=spawnPlateBody(...spawn,field),frames=[],bounds={minX:0,maxX:0,minZ:0,maxZ:0,height:0};
  let last='';
  function pose(index,warp=false){
    const x=body.x/PLATE_SCALE,y=body.y/PLATE_SCALE,z=body.z/PLATE_SCALE;
    frames.push({x,y,z,index,warp});
    bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);
    bounds.minZ=Math.min(bounds.minZ,z);bounds.maxZ=Math.max(bounds.maxZ,z);
    bounds.height=Math.max(bounds.height,-y);
  }
  pose(-1);
  for(const [index,step] of sequence.entries()){
    for(let t=0;t<step.ticks;t++){
      const input={};
      const warp=step.action.startsWith('teleport-') && t===0;
      if(warp){input.teleport=true;input[step.action.slice(9)]=true;}
      else if(step.action.startsWith('dash-')){input.dash=!last.startsWith('dash');input[step.action.slice(5)]=true;}
      else if(step.action==='jump' || step.action==='dash'){input[step.action]=last!==step.action;}
      else if(step.action!=='wait' && !step.action.startsWith('teleport-'))input[step.action]=true;
      stepPlateBody(body,input,plan,field,maxX,abilities,basis,frames.length-1);
      pose(index,warp);
      last=step.action;
    }
  }
  return {frames,bounds};
}

function element(tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}
function button(label,handler){
  const node=element('button',label);node.type='button';node.addEventListener('click',handler);return node;
}
function draw(canvas,tape,tick){
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const w=Math.max(1,Math.round(canvas.clientWidth||320)),h=114,ratio=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.fillStyle='#101d28';ctx.fillRect(0,0,w,h);
  const b=tape.bounds;
  const left=b.minX+.4*b.minZ,right=b.maxX+.4*b.maxZ;
  const sx=(w-28)/Math.max(18,right-left);
  const sy=(h-27)/Math.max(14,b.height+.35*(b.maxZ-b.minZ));
  const px=p=>w/2+(p.x+.4*p.z-(left+right)/2)*sx;
  const py=p=>h-12+(p.y-.35*(p.z-b.minZ))*sy;
  ctx.strokeStyle='#3b5462';ctx.beginPath();ctx.moveTo(6,py({y:0,z:0}));ctx.lineTo(w-6,py({y:0,z:0}));ctx.stroke();
  ctx.strokeStyle='#66a898';ctx.lineWidth=1.5;ctx.beginPath();
  const start=Math.max(0,tick-160);
  for(let i=start;i<=tick;i++){
    const p=tape.frames[i];
    if(i===start||p.warp)ctx.moveTo(px(p),py(p));
    else ctx.lineTo(px(p),py(p));
  }
  ctx.stroke();
  const p=tape.frames[tick];
  ctx.fillStyle='#7ce3bf';ctx.beginPath();ctx.arc(px(p),py(p)-6,6,0,2*Math.PI);ctx.fill();
  ctx.fillStyle='#e9fff7';ctx.beginPath();ctx.arc(px(p)-1.8,py(p)-8,1.6,0,2*Math.PI);ctx.fill();
}

export function mountTutorialMacro(container,game){
  if(!document.querySelector('link[data-movement-lab]')){
    const link=element('link');link.rel='stylesheet';link.dataset.movementLab='';
    link.href=new URL('./tutorial-movement.css',import.meta.url).href;document.head.append(link);
  }
  const sequence=structuredClone(drafts.get(game)??emote);
  const section=element('section');section.className='macro-lab';section.setAttribute('aria-label','Gravy Guy macro practice');
  const header=element('h3','Gravy Guy practice double');
  const help=element('p','Set an action and its duration in 120 Hz ticks. Jump and dash fire on press. A teleport moves once in the chosen direction and waits out its remaining ticks.');
  const list=element('ol'),toolbar=element('div');toolbar.className='macro-tools';
  const canvas=element('canvas');canvas.setAttribute('aria-label','Gravy Guy practice double replay');canvas.setAttribute('role','img');
  const readout=element('output');readout.setAttribute('aria-live','off');
  const status=element('p');status.setAttribute('role','status');
  let frame=null,tape=null,closed=false;
  function stop(){if(frame!==null)cancelAnimationFrame(frame);frame=null;}
  function show(tick){
    const p=tape.frames[tick],row=p.index>=0?list.children[p.index]:null;
    for(const li of list.children)li.classList.toggle('playing',li===row);
    const action=p.index>=0?labels.get(sequence[p.index].action):'Start';
    readout.value='Tick '+tick+' / '+(tape.frames.length-1)+' · '+action+' · x '+p.x.toFixed(1)+' · height '+(-p.y).toFixed(1)+' · z '+p.z.toFixed(1);
    draw(canvas,tape,tick);
  }
  function replay(){
    stop();
    try{tape=recordTutorialMacro(sequence,game.getMovementSource());}
    catch(error){status.textContent=error.message;return;}
    drafts.set(game,structuredClone(sequence));status.textContent='Playing from rest.';
    show(0);const start=performance.now();
    function animate(now){
      if(closed||!section.isConnected){stop();return;}
      const tick=Math.min(tape.frames.length-1,Math.floor((now-start)*PLATE_HZ/1000));
      show(Math.max(0,tick));
      if(tick===tape.frames.length-1){frame=null;status.textContent='Sequence complete.';}
      else frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  }
  function edited(){
    stop();
    for(const li of list.children)li.classList.remove('playing');
    const valid=sequence.every(s=>Number.isInteger(s.ticks)&&s.ticks>=1&&s.ticks<=maxTicks);
    replayButton.disabled=!valid;
    if(valid)drafts.set(game,structuredClone(sequence));
    readout.value='';status.textContent=valid?'Replay to run the edited sequence.':'Enter a whole duration from 1 to '+maxTicks+' ticks.';
    canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);
  }
  function rows(){
    list.replaceChildren();add.disabled=sequence.length===maxSteps;
    sequence.forEach((step,i)=>{
      const row=element('li'),action=element('select'),ticks=element('input'),n=i+1;
      action.setAttribute('aria-label','Step '+n+' action');
      for(const [value,name] of options)action.add(new Option(name,value));
      action.value=step.action;action.onchange=()=>{step.action=action.value;edited();};
      ticks.type='number';ticks.min=1;ticks.max=maxTicks;ticks.step=1;ticks.value=Number.isInteger(step.ticks)?step.ticks:'';
      ticks.setAttribute('aria-label','Step '+n+' held ticks');
      ticks.oninput=()=>{step.ticks=ticks.valueAsNumber;edited();};
      const remove=button('×',()=>{sequence.splice(i,1);rows();edited();});
      remove.disabled=sequence.length===1;remove.setAttribute('aria-label','Remove step '+n);
      row.append(element('span',String(n)),action,ticks,remove);list.append(row);
    });
  }
  const add=button('Add step',()=>{if(sequence.length<maxSteps)sequence.push({action:'wait',ticks:12});rows();edited();});
  const reset=button('Load emote',()=>{sequence.splice(0,sequence.length,...structuredClone(emote));rows();edited();});
  const replayButton=button('Replay macro',replay);
  toolbar.append(add,reset,replayButton);
  section.append(header,help,list,toolbar,canvas,readout,status);container.append(section);rows();replay();
  return ()=>{closed=true;stop();section.remove();};
}
