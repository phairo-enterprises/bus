import {createSavedScenePresentation} from './saved-scene-presentation.js';
import {openFrameComparison} from './frame-comparison-commands.js';
import {planSequence,captureSequence,sequenceStore} from './frame-comparison-sequence.js';
import {sceneEnvironment} from './scene-environment.js';
import {graphicsEdition} from './graphics-edition.js';
import {centerRasterMode,worldRasterMode} from './plate-display.js';
import {lightingMode} from './bounce-lighting.js';
import {cabinetDetail} from './cabinet-shell.js';

const key=(id,label,run)=>({id,label,run});

function describe(state,canvas){
  const doc=canvas.ownerDocument,root=doc.getElementById('plate');
  return {titleBuild:doc.body.dataset.titleBuild,plateBuild:root?.dataset.titleBuild,screenId:root?.dataset.screenId,
    environmentRevision:sceneEnvironment(state.mapId).revision,renderer:'Canvas 2D · MAX fallback',
    viewportWidth:canvas.clientWidth,viewportHeight:canvas.clientHeight,devicePixelRatio:doc.defaultView.devicePixelRatio,
    graphicsEdition:graphicsEdition(),worldRaster:worldRasterMode(),centerRaster:centerRasterMode(),
    lighting:lightingMode(),cabinetDetail:cabinetDetail()};
}

export function openComparisonSequences(ctx,scene,back,{browser=window,targets}={}){
  const doc=browser.document,store=sequenceStore(browser);
  let active,name,savedId,serial=0;
  function page(spec){
    let current;
    ctx.show({...spec,items:spec.items.map(item=>({...item,run:()=>{if(current())return item.run();}}))});
    current=ctx.currentVisit();
    return current;
  }
  function edit(label,value,submit){
    let current;
    ctx.edit(label,value,input=>{if(current())return submit(input);},()=>{if(current())show();});
    current=ctx.currentVisit();
  }
  async function run(work,done){
    const current=ctx.currentVisit(),job=++serial;
    try{
      const result=await work();
      if(job===serial && current())done(result);
    }catch(error){if(job===serial && current())show(error.message);}
  }
  function install(sequence,title,id){
    active=sequence;name=title;savedId=id;
    show();
  }
  function saved(){
    return run(()=>store.list(),rows=>page({id:'comparison-sequence-list',title:'Saved sequences',
      description:rows.length?'Stored on this device.':'No sequences saved on this device.',back:()=>show(),
      items:rows.map(row=>key('sequence-'+row.id,row.name+' · '+row.ticks.length+' pairs',
        ()=>run(()=>store.open(row.id),sequence=>install(sequence,row.name,row.id))))}));
  }
  function save(){
    edit('Sequence name',savedId?name:'',value=>run(()=>store.save(value,active.packages),
      row=>install(active,row.name,row.id)));
  }
  function remove(){
    const id=savedId;
    page({id:'comparison-sequence-remove',title:'Remove saved sequence?',description:name,back:()=>show(),
      items:[key('keep','Keep saved sequence',()=>show()),key('confirm','Remove from device',()=>
        run(()=>store.remove(id),()=>install(active,'Unsaved sequence',null)))]});
  }
  async function capture(text){
    const plan=planSequence(scene,text);
    const canvas=doc.createElement('canvas'),content=doc.createElement('div'),status=doc.createElement('p');
    canvas.style.cssText='width:min(34rem,76vw);height:min(26vh,18rem);max-width:100%';
    canvas.setAttribute('aria-label','Isolated recording comparison');
    content.append(canvas,status);
    let presentation,release,closed=false;
    function close(){
      if(closed)return;
      closed=true;
      browser.removeEventListener('pagehide',close);
      try{presentation?.destroy();}finally{release?.();}
    }
    const current=page({id:'comparison-sequence-capture',title:'Capturing comparison sequence',content,
      onClose:close,back:()=>show(),items:[key('cancel','Cancel capture',()=>show())]});
    if(!current() || closed)return;
    browser.addEventListener('pagehide',close);
    try{
      release=ctx.parkSavedScenePlayback();
      presentation=createSavedScenePresentation(plan.scene,canvas,null,targets);
      const sequence=await captureSequence(plan,presentation,(state,target)=>{
        status.textContent='Tick '+state.tick+' · Fields and Outer sphere';
        return describe(state,target);
      },()=>!closed && current());
      if(!closed && current())install(sequence,'Unsaved sequence',null);
    }catch(error){
      if(!closed && current())show('Capture unavailable · '+error.message);
    }finally{close();}
  }
  function show(note=''){
    const items=[],lines=[note];
    if(active){
      lines.push(name+' · '+active.width+' × '+active.height+' px · Ticks '+active.ticks.join(', '),
        'Selected scene SHA-256 · '+active.sha256);
      active.ticks.forEach((tick,i)=>items.push(key('pair-'+i,'Tick '+tick,()=>
        run(()=>active.open(i),record=>openFrameComparison(ctx,{browser,back:()=>show(),retained:{record,name}})))));
      items.push(key('save','Save sequence as',save));
      if(savedId)items.push(key('remove','Remove saved sequence',remove));
    }
    if(scene){
      const end=scene.session.tick;
      lines.push('Selected recording through tick '+end+'. Enter exact ticks separated by spaces or commas.');
      items.push(key('capture','Compare recorded ticks',()=>edit('Recorded ticks · 0 to '+end,'',capture)));
    }else lines.push('Open a saved recording in Saved work to capture new pairs.');
    lines.push('Isolated replay view. No historical camera or physical performance measurement.');
    items.push(key('saved','Saved sequences',saved));
    page({id:'comparison-sequences',title:'Comparison sequences',description:lines.filter(Boolean).join('\n'),items,back});
  }
  show();
}
