import {locusReading} from './locus-canvas.js';
import {createMovementExperiment} from './tutorial-movement-model.js';

function loadStyles(){
  if(document.querySelector('link[data-movement-lab]'))return;
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=new URL('./tutorial-movement.css',import.meta.url).href;
  link.dataset.movementLab='';
  document.head.append(link);
}
function element(tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}
export function paintMovementTrial(canvas,poses,selected){
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const width=Math.max(1,Math.round(canvas.clientWidth||320)),height=120;
  const density=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(width*density)||canvas.height!==Math.round(height*density)){
    canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);
  }
  ctx.setTransform(density,0,0,density,0,0);
  ctx.fillStyle='#101d28';ctx.fillRect(0,0,width,height);
  const reverse=selected.endsWith('-brake');
  const origin=reverse?width*.50:15,scale=reverse?width*.45:width-33;
  poses.forEach((pose,i)=>{
    const ground=37+i*40;
    ctx.strokeStyle='#435660';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(8,ground);ctx.lineTo(width-8,ground);ctx.stroke();
    for(let j=0;j<=8;j++){
      const x=9+(width-18)*j/8;
      ctx.beginPath();ctx.moveTo(x,ground-3);ctx.lineTo(x,ground+1);ctx.stroke();
    }
    // Show depth as an oblique ground axis and height above each lane.
    const x=origin+pose.x*scale, y=ground-7+Math.min(0,pose.y)*24-Math.abs(pose.z)*18;
    ctx.fillStyle=pose.color;ctx.beginPath();ctx.arc(x,y,5.6,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f1fcff';ctx.beginPath();ctx.arc(x-1.6,y-1.8,1.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#d7e5eb';ctx.font='10px monospace';ctx.textAlign='right';
    const p=pose.raw;
    const reserve=selected.startsWith('retain-')?'   reserve '+p.retention+' ticks':'';
    locusReading.fill(ctx,'x '+p.x.toFixed(1)+'   height '+(-p.y).toFixed(1)+'   z '+p.z.toFixed(1)+(p.gear?'   G'+p.gear:'')+reserve,width-8,ground-23);
  });
}

export function createMovementLab(game){
  const lab=createMovementExperiment(game);
  let frame=null,section=null,refresh=null;
  function close(){
    if(frame!==null)cancelAnimationFrame(frame);
    frame=null;refresh=null;section?.remove();section=null;
  }
  function mount(container,propertyId){
    close();loadStyles();lab.sync();
    if(propertyId)lab.select(propertyId);
    section=element('section');
    section.className='movement-lab';section.setAttribute('aria-label','Movement comparison');
    const property=element('select'), number=element('input');
    const propertyLabel=element('label','Movement property'), numberLabel=element('label','Proposed value');
    number.type='number';number.step='1';number.inputMode='numeric';
    propertyLabel.append(property);numberLabel.append(number);
    for(const field of lab.state().properties)property.add(new Option(field.label,field.id));
    const controls=element('div');controls.className='movement-lab-controls';controls.append(propertyLabel,numberLabel);
    const help=element('p'),action=element('p');
    const readings=element('div');readings.className='movement-lab-values';
    const outputs=lab.sample().map(lane=>{
      const label=element('span',lane.label+' ');
      label.style.borderColor=lane.color;
      const out=element('output');out.dataset.lane=lane.id;label.append(out);readings.append(label);
      return out;
    });
    const canvas=element('canvas');canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label','Previous, current and proposed movement replays from top to bottom, at the same scale. Coordinates are in world pixels.');
    const apply=element('button','Apply to player'),replay=element('button','Replay');
    apply.type=replay.type='button';
    const buttons=element('div');buttons.className='movement-lab-buttons';buttons.append(apply,replay);
    const status=element('p');status.setAttribute('role','status');
    let field;
    refresh=(message='',preserveInput=false)=>{
      const state=lab.state();
      field=state.properties.find(f=>f.id===state.selected);
      property.value=state.selected;
      number.min=field.min;number.max=field.max;number.disabled=field.min===field.max;
      if(!preserveInput)number.value=state.values[2];
      outputs.forEach((output,i)=>{output.value=String(state.values[i]);});
      help.textContent=field.description;
      action.textContent=state.action+(state.linkedHistory?' Previous also uses its earlier gear table because that value exceeds the current table bounds.':'');
      apply.disabled=state.values[1]===state.values[2];
      status.textContent=message || (!apply.disabled && state.identical?'Both settings produce the same path and gear changes in this trial.':'');
    };
    property.addEventListener('change',()=>{lab.select(property.value);refresh();});
    number.addEventListener('input',()=>{
      try{lab.propose(number.valueAsNumber);refresh('',true);}
      catch(error){status.textContent=error.message;apply.disabled=true;}
    });
    apply.addEventListener('click',()=>{
      const changed=lab.apply();
      refresh(changed?'Applied to '+lab.state().name+'. All three dummies restarted.':'Player settings changed or this map is locked. Compare the current values again.');
    });
    replay.addEventListener('click',()=>{lab.replay();});
    section.append(controls,help,action,readings,canvas,buttons,status);
    container.append(section);refresh();
    function draw(){
      if(!section?.isConnected){close();return;}
      paintMovementTrial(canvas,lab.sample(),field.id);
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return close;
  }
  return {mount,close,sample:lab.sample,property:()=>lab.state().selected,select(id){lab.select(id);refresh?.();}};
}
