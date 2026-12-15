import {DEV_SPIRAL_LEVELS} from './dev-spiral-path.js';
import {PORTALS_PER_PLATE,boardAt,levelPoint,routeFromCode} from './spiral-portals.js';

export function spiralPanel({portals,actor,levelNumber,startRun,claim,hasPlate,formatTime}){
  const el=(tag,body='')=>{const item=document.createElement(tag);item.textContent=body;return item;};
  const root=el('section'), current=boardAt(actor);
  const control=(text,run)=>{const b=el('button',text);b.type='button';b.className='panel-option';b.onclick=run;return b;};
  function field(label,input){
    const node=el('label',label);node.className='field-label';node.append(input);return node;
  }
  const status=el('p');status.setAttribute('role','status');
  const summary=el('p'), best=el('p'), code=el('input');
  code.type='text';code.maxLength=100;code.autocomplete='off';code.spellcheck=false;
  function picker(label,initial){
    const level=el('input');level.type='number';level.min=1;level.max=DEV_SPIRAL_LEVELS.length;level.step=1;
    level.value=Number.isInteger(levelNumber)?levelNumber:(current?.level??1);
    const which=el('select');
    function fill(){
      const previous=which.value || initial;
      which.replaceChildren(new Option('Start','start'),new Option('Finish','finish'));
      if(portals.extra(level.valueAsNumber))which.add(new Option('Placed point','extra'));
      which.value=[...which.options].some(o=>o.value===previous)?previous:initial;
    }
    function value(){
      const n=level.valueAsNumber;
      if(!Number.isInteger(n)||!DEV_SPIRAL_LEVELS[n-1])return null;
      return which.value==='extra'?portals.extra(n):levelPoint(n,which.value);
    }
    fill();
    root.append(field(label+' level',level),field(label+' point',which));
    level.oninput=()=>{fill();update();};which.onchange=()=>update();
    return {fill,value};
  }
  const from=picker('Start','start'),to=picker('Destination','finish');
  function show(route){
    if(!route){code.value='';best.textContent='Choose two distinct valid points.';return;}
    code.value=route.code;
    const record=portals.best(route.code);
    best.textContent=record?'Device best · '+formatTime(record):'No finish recorded on this device.';
  }
  function update(){
    const a=from.value(),b=to.value();
    show(a&&b&&routeFromCode([a,b].map(p=>[p.level,p.x,p.z].join(',')).join('>')));
  }
  function selected(){
    const route=routeFromCode(code.value);
    if(!route){status.textContent='Enter a valid Dev Spiral link code, or choose two distinct points.';return null;}
    return route;
  }
  code.onchange=()=>{const route=selected();if(route)show(route);};
  const forward=control('Run from start',()=>{const r=selected();if(r)startRun(r);});
  const reverse=control('Run in reverse',()=>{const r=selected();if(r)startRun(routeFromCode(r.code.split('>').reverse().join('>')));});
  const copy=control('Copy challenge code',async()=>{
    const route=selected();if(!route)return;
    try{await navigator.clipboard.writeText(route.code);status.textContent='Challenge code copied.';}
    catch{code.focus();code.select();status.textContent='Copy the selected challenge code.';}
  });
  const placed=control('Place earned point here',()=>{
    try{const p=portals.place(actor);status.textContent='Point placed on level '+p.level+'.';from.fill();to.fill();update();placed.disabled=true;}
    catch(error){status.textContent=error.message;}
  });
  const earned=portals.earnedCount(),count=Math.floor(earned/PORTALS_PER_PLATE);
  summary.textContent=(current?'Standing on level '+current.level+' · ':'')+portals.visitedCount+' points visited · '+
    earned+' extra portals earned · '+PORTALS_PER_PLATE+' earn a workshop plate.';
  root.prepend(summary);
  placed.disabled=!current||!portals.earned(current.level)||Boolean(portals.extra(current.level));
  root.append(best,forward,reverse,field('Challenge code · paste a shared route here',code),copy,placed);
  const links=portals.codes();
  if(links.length){
    const saved=el('select');saved.add(new Option('Choose a completed link',''));
    for(const r of links)saved.add(new Option('Level '+r.from.level+' → '+r.to.level+' · '+formatTime(portals.best(r.code)),r.code));
    saved.onchange=()=>{if(saved.value)show(routeFromCode(saved.value));};
    root.append(field('Completed links',saved));
  }
  for(let n=1;n<=count;n++){
    if(hasPlate(n))continue;
    root.append(control('Claim earned plate '+n,()=>{try{claim(n);}catch(e){status.textContent=e.message;}}));
    break;
  }
  if(portals.active)root.append(control('End current run',()=>{portals.cancel();status.textContent='Run ended.';}));
  root.append(status);update();return root;
}

// A single projected world target is shared by Canvas and WebGL.
export function spiralMarker(root,openBoard){
  const mark=document.createElement('button');mark.type='button';
  mark.style.cssText='position:absolute;z-index:2;pointer-events:none;transform:translate(-50%,-100%);'+
    'border-bottom:2px solid #75e0ca;background:#0b142be8;color:#f1fbff;padding:2px 6px;white-space:nowrap;font:600 12px var(--locus-display, "Locus Bitmap", "Locus Text", monospace)';
  let displayed=null;
  mark.onclick=()=>{if(displayed)openBoard(displayed.level);};
  mark.hidden=true;root.append(mark);
  return (run,nearbyPoint,project)=>{
    const p=run?(run.started===null?run.from:run.to):nearbyPoint;
    displayed=run?null:p;
    const screen=p && project(p);
    const hidden=!screen;
    if(mark.hidden!==hidden)mark.hidden=hidden;
    if(hidden)return;
    mark.style.pointerEvents=run?'none':'auto';mark.tabIndex=run?-1:0;
    mark.style.left=screen.x*100+'%';mark.style.top=screen.y*100+'%';
    mark.textContent=(run?(run.started===null?'Start':'Finish'):'Point portal')+' · '+p.level;
    mark.title=run?'':'Open level '+p.level+' board';
  };
}
