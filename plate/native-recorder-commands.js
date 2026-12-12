import {nativeInputNames} from './native-movement-history.js';
import {PLATE_SCALE} from './plate-movement.js';
import {downloadScene} from '../world/scene-snapshots.js';

const unavailable='Freeze requires local courtyard play, loaded terrain and a free sphere. Leave rides, active plates and carried furniture first.';
const directions=['still','forward','backward','left','right'];
const steps=[1,12,120];

function reading(history,tick) {
  const row=history.inspect(tick);
  if(!row)return 'Tick '+tick+' · No retained sample';
  const buttons=row.length===9?'Checkpoint':nativeInputNames(row).join(', ')||'No buttons';
  const stick=row[12]?' · Stick '+row.slice(10).join(', '):'';
  return 'Tick '+tick+' · '+buttons+stick+' · Position '+row.slice(1,4).map(n=>n/PLATE_SCALE).join(', ');
}

// The branch uses the live game's own clock. A saved playback hold would pause
// the very simulation needed for stepping. Only release pending input here.
export function openNativeRecorder(ctx,back) {
  const recorder=ctx.world.recorder, doc=document, win=doc.defaultView;
  const content=doc.createElement('p');
  let direction='forward', count=12, jump=false, clutch=false;
  let owner=0, closed=false, frame=null, parked=false, inspected=null;
  function release() {
    if(ctx.releaseInputs)ctx.releaseInputs();
    else {ctx.world.clear();ctx.game.clearInput();}
  }
  function close() {
    if(closed)return;
    closed=true;
    if(frame!==null)win.cancelAnimationFrame(frame);
    doc.removeEventListener('visibilitychange',suspend);
    win.removeEventListener('pagehide',hide);
    try {if(parked)recorder.return();}
    finally {release();}
  }
  function finish(note='') {close();back(note);}
  function attempt(run) {
    const visit=owner;
    return (...args)=>{
      if(closed || visit!==owner)return;
      try {return run(...args);}
      catch(error){finish();throw error;}
    };
  }
  function onClose() {
    const visit=++owner;
    return ()=>{if(owner===visit)close();};
  }
  function suspend(){
    if(doc.hidden)pauseBranch();
  }
  function hide(event){
    // A cached page keeps the mounted keyboard and any nested replay.
    // Pause both clocks without disposing the parked player underneath.
    if(event.persisted)pauseBranch();
    else close();
  }
  function pauseBranch(){
    if(recorder.running)attempt(()=>{pause();show();})();
  }
  function paint() {
    const h=recorder.history,r=h.range();
    const coverage=(n,a,b)=>n?n+' ('+a+'–'+b+')':'0';
    const result=inspected!==null?h.replay(inspected):null;
    content.textContent='Checkpoints '+coverage(r.checkpoints,r.firstCheckpoint,r.lastCheckpoint)+
      ' · Detailed ticks '+coverage(r.details,r.firstDetail,r.lastDetail)+' · '+
      reading(h,inspected??h.latest)+(result?.body?' · Exact native replay from tick '+result.start:
        result?.dependency?' · '+result.dependency:'');
  }
  function observe() {
    frame=null;
    if(closed || !recorder.running)return;
    if(!ctx.isPage('dev-native-recorder')){pause();return;}
    try{paint();frame=win.requestAnimationFrame(observe);}
    catch(error){finish();ctx.toast(error.message);}
  }
  function pause() {
    if(frame!==null)win.cancelAnimationFrame(frame);
    frame=null;
    if(recorder.running){recorder.run(false);release();}
  }
  function inspect() {
    pause();
    const h=recorder.history, cleanup=onClose();
    ctx.edit('Inspect movement tick',String(inspected??h.latest),attempt(value=>{
      if(!/^\d+$/.test(value) || !Number.isSafeInteger(+value))throw Error('Enter a nonnegative tick number.');
      inspected=+value;show();
    }),attempt(show),cleanup);
  }
  function capture() {
    const scene=ctx.world.capture();
    if(!scene)throw Error(unavailable);
    return scene;
  }
  async function replay() {
    const current=ctx.currentVisit();
    let entered=false;
    try{
      const {openRecording}=await import('./saved-scene-playback.js');
      if(!current() || closed)return;
      const scene=capture();
      // Hand the parked branch to the playback page. Back restores the
      // recorder subcontext, while a total dismissal also returns the branch.
      const dismiss=onClose();
      entered=true;
      openRecording(ctx,scene,show,dismiss);
    }catch(error){
      if(!entered && !current())return;
      finish();throw error;
    }
  }
  function show() {
    if(closed)return;
    const cleanup=onClose();
    const frozen=recorder.frozen, running=recorder.running;
    const available=recorder.available(), h=recorder.history;
    const item=(id,label,run,disabled=false)=>({id,label,disabled,run:attempt(run)});
    const items=[item('inspect','Inspect retained tick',inspect,!h.range().checkpoints && !h.range().details)];
    if(!frozen) {
      items.push(item('refresh','Refresh coverage',()=>{inspected=null;show();}));
      items.push(item('freeze','Freeze current sphere',()=>{
        release();
        if(!recorder.freeze())throw Error(unavailable);
        parked=true;inspected=null;show();
      },!available));
      for(const seconds of [0,5,30])items.push(item('retain-'+seconds,seconds?'Keep '+seconds+' seconds':'Checkpoints only',()=>{
        h.retention(seconds);inspected=null;show();
      },h.seconds===seconds));
    }else if(!running) {
      items.push(
        item('direction','Direction · '+direction,()=>{direction=directions[(directions.indexOf(direction)+1)%directions.length];show();}),
        item('count','Step length · '+count+' ticks',()=>{count=steps[(steps.indexOf(count)+1)%steps.length];show();}),
        item('jump','Jump · '+(jump?'on':'off'),()=>{jump=!jump;show();}),
        item('clutch','Clutch · '+(clutch?'on':'off'),()=>{clutch=!clutch;show();},!ctx.game.getState().hasClutch),
        item('step','Step branch',()=>{
          if(recorder.step(direction,count,jump,clutch)!==count)throw Error('Step interrupted. Check courtyard terrain and game focus.');
          inspected=null;show();
        }),
        item('run','Run branch',()=>{
          if(!recorder.run(true))throw Error('Movement branch unavailable.');
          if(direction!=='still')ctx.game.press(direction);
          if(jump)ctx.game.press('jump');
          if(clutch)ctx.game.press('clutch');
          inspected=null;show();observe();
        }),
        item('replay-branch','Replay retained movement',replay,!h.range().details && !h.range().checkpoints),
        item('export-branch','Export detached scene',()=>{
          const scene=capture(),text=JSON.stringify(scene);
          if(new Blob([text]).size>36e6)throw Error('The snapshot exceeds 36 MB.');
          downloadScene(text,'courtyard-branch-'+scene.session.tick+'.json');
        })
      );
    }else items.push(item('pause','Pause branch',()=>{pause();show();}));
    items.push(item('return',frozen?'Return to parked player':'Back to Saved work',()=>finish(frozen?'Original body and recording restored.':'')));
    paint();
    ctx.show({id:'dev-native-recorder',title:'Movement recorder',description:[
      frozen?(running?'Detached branch running':'Detached branch paused'):available?'Local courtyard':unavailable,
      h.seconds?'Retention '+h.seconds+' s':'Checkpoints only'
    ].join(' · '),content,items,onClose:cleanup,back:attempt(()=>finish())});
  }
  doc.addEventListener('visibilitychange',suspend);
  win.addEventListener('pagehide',hide);
  attempt(show)();
}
