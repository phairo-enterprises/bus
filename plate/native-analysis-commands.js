import {inspectNativeReplay} from './native-replay-analysis.js';

const value=v=>v===undefined?'unavailable':JSON.stringify(v);
const read=(name,v)=>name+' '+value(v);
const button=(id,label,run,disabled=false)=>({id,label,run,disabled});

function describe(report,frame,view){
  const {fields,events,admitted}=frame;
  if(view==='inputs')return [
    admitted?'Buttons '+(admitted.buttons.join(', ')||'none')+' · Mask '+admitted.mask+' · Stick X/Z/strength '+admitted.stick.join(', '):'No retained input',
    read('Frame',events.frame),read('World tick',events.worldTick),read('Basis',events.basis),
    read('Nook engagement',events.nookEngage),events.view?read('View change',events.view):'No retained view change'
  ].join(' · ');
  if(view==='environment')return [
    events.seed?'Interval seed':'No new seed',read('Map',report.identity?.environment),read('Collision sweep',events.collision),
    events.sweepChanged===null?'Previous sweep unavailable':events.sweepChanged?'Sweep changed':'Same sweep',
    read('Bounds',events.bounds),read('Replayed contact',events.contact),read('Replayed landing',events.landing),
    read('Workshop shapes',events.shapes),read('Gravity fluid',events.gravity),read('Terrain',events.terrain),read('Housing',events.housing),
    read('Moving slabs',events.moving),read('Solids',events.solids),events.boundary
  ].filter(Boolean).join(' · ');
  if(view==='proof')return [
    read('Component',frame.component),read('Timebase and scales',report.identity?.numeric),
    read('Recorded proof',frame.proof),read('Computed proof',frame.replayedProof)
  ].join(' · ');
  return [
    frame.status==='diverged'?(frame.differences.length?'Differences in '+frame.differences.join(', '):
      'Pose agrees. Full state or input proof differs. Cause unknown.'):frame.dependency,
    'Recorded → replayed · fixed units',
    ...fields.map(f=>f.name+' '+value(f.recorded)+' → '+value(f.replayed))
  ].filter(Boolean).join(' · ');
}

export function openNativeAnalysis(ctx,scene,back,current=()=>true,at){
  const report=inspectNativeReplay(scene);
  const {first,last,prefixEnd,firstDifference,firstUnavailable,starts}=report;
  const prefix=prefixEnd===null?'No verified prefix':'Verified prefix '+first+'–'+prefixEnd;
  const initial=Number.isSafeInteger(at) && first<=at && at<=last?at:firstDifference??firstUnavailable??last;
  function show(tick=initial,view='pose'){
    if(!current())return;
    const frame=report.frame(tick);
    const content=document.createElement('p');
    content.style.overflowWrap='anywhere';
    content.textContent=describe(report,frame,view);
    const seek=at=>show(at,view);
    const refresh=()=>seek(tick);
    let here=()=>true;
    const guard=run=>()=>{if(current() && here())return run();};
    function edit(){
      let editing=()=>true;
      ctx.edit('Detailed tick '+first+'–'+last,String(tick),text=>{
        if(!current() || !editing())return;
        if(!/^\d+$/.test(text))throw Error('Enter a tick number.');
        seek(Number(text));
      },()=>{if(current() && editing())refresh();});
      editing=ctx.currentVisit?.()??editing;
    }
    const items=[
      button('difference','First divergence'+(firstDifference===null?' · none observed':' · '+firstDifference),()=>show(firstDifference),firstDifference===null),
      button('unavailable','First unavailable tick'+(firstUnavailable===null?' · none':' · '+firstUnavailable),()=>show(firstUnavailable),firstUnavailable===null),
      button('pose','Compare state fields',()=>show(tick,'pose')),
      button('inputs','Admitted inputs and camera',()=>show(tick,'inputs')),
      button('environment','Environment and events',()=>show(tick,'environment')),
      button('proof','Component and proofs',()=>show(tick,'proof')),
      button('previous','Previous tick',()=>seek(tick-1),tick===first),
      button('next','Next tick',()=>seek(tick+1),tick===last),
      button('seek','Go to tick',edit),
      button('interval','Next verified seed',()=>seek(starts.find(start=>start>tick)??starts[0]),!starts.length),
      button('back',at===undefined?'Back to Saved work':'Back to dependencies',()=>back())
    ];
    ctx.show({id:'dev-native-analysis',title:'Native replay · tick '+tick+' · '+frame.status,
      description:prefix+' · Detailed range '+first+'–'+last,content,
      items:items.map(item=>({...item,run:guard(item.run)})),back:guard(()=>back())});
    here=ctx.currentVisit?.()??here;
  }
  show();
}
