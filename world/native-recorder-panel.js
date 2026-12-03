import {nativeInputNames} from '../plate/native-movement-history.js';
import {PLATE_SCALE} from '../plate/plate-movement.js?v=void-20261202-1';

export function nativeRecorderPanel(recorder) {
  const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
  const details=node('details'), summary=node('summary','Courtyard movement recorder');
  const controls=node('fieldset'), legend=node('legend','Detached movement branch');
  const description=node('p','Freeze the sphere to try movement on this terrain. Closing Scene snapshots returns to the parked player.');
  const status=node('p'), result=node('p');
  result.setAttribute('role','status');
  const select=(label,options)=>{
    const field=node('label',label+' '), input=node('select');
    for(const [value,text] of options)input.add(new Option(text,String(value)));
    field.append(input);return {field,input};
  };
  const button=(text,run)=>{
    const el=node('button',text);el.type='button';el.onclick=run;return el;
  };
  const retention=select('Detailed input retention',[[30,'30 seconds'],[5,'5 seconds'],[0,'Checkpoints only']]);
  const direction=select('Move',[['still','Stand still'],['forward','Forward'],['backward','Backward'],['left','Strafe left'],['right','Strafe right']]);
  const ticks=select('Advance',[[1,'1 tick'],[12,'12 ticks'],[120,'1 second']]);
  const checkbox=text=>{
    const field=node('label'),input=node('input');input.type='checkbox';field.append(input,' '+text);return {field,input};
  };
  const jump=checkbox('Jump'),clutch=checkbox('Clutch');
  const tick=node('input'), tickLabel=node('label','Recorded tick ');
  tick.type='number';tick.min='0';tick.step='1';tickLabel.append(tick);
  function refresh(){
    const history=recorder.history, range=history.range();
    retention.input.value=String(history.seconds);
    status.textContent=range.checkpoints+' checkpoints · '+range.details+' detailed steps'+
      (range.details?' from tick '+range.firstDetail+' to '+range.lastDetail:'')+'.';
    tick.max=String(history.latest);tick.value=tick.max;
    freeze.disabled=recorder.frozen || !recorder.available();back.disabled=drive.disabled=!recorder.frozen;
    step.disabled=!recorder.frozen || recorder.running;
    drive.textContent=recorder.running?'Pause movement branch':'Play movement branch';
  }
  const inspect=button('Inspect movement tick',()=>{
    const row=recorder.history.inspect(tick.valueAsNumber);
    if(!row){result.textContent='No sample retained at this tick.';return;}
    const pose=row.slice(1,4).map(n=>Number((n/PLATE_SCALE).toFixed(4)));
    const stick=row[12]?' · Stick '+row.slice(10,13).join(', '):'';
    result.textContent='Tick '+row[0]+' · Position '+pose.join(', ')+' · '+
      (row.length===9?'Checkpoint':(nativeInputNames(row).join(', ')||'No buttons')+stick)+'.';
  });
  const freeze=button('Freeze current sphere',()=>{
    result.textContent=recorder.freeze()?'Original player parked. The branch is ready.':'Return to the local courtyard and leave any ride or carried furniture to freeze.';
    refresh();
  });
  const step=button('Step branch',()=>{
    const count=recorder.step(direction.input.value,Number(ticks.input.value),jump.input.checked,clutch.input.checked);
    refresh();if(count)inspect.click();else result.textContent='Waiting for the courtyard terrain.';
  });
  const drive=button('Play movement branch',()=>{
    recorder.run(!recorder.running);
    result.textContent=recorder.running?'Use the movement keys while this button has focus.':'Movement branch paused.';
    refresh();
  });
  drive.dataset.recordingDrive='';
  drive.addEventListener('blur',()=>{if(recorder.running){recorder.run(false);refresh();}});
  const back=button('Return to parked player',()=>{
    recorder.return();refresh();result.textContent='Returned to the original player and recording.';
  });
  retention.input.onchange=()=>{recorder.history.retention(Number(retention.input.value));refresh();};
  controls.append(legend,description,freeze,drive,direction.field,ticks.field,jump.field,clutch.field,step,back);
  details.append(summary,retention.field,status,tickLabel,inspect,controls,result);
  details.addEventListener('toggle',()=>{if(details.open)refresh();});
  refresh();return details;
}
