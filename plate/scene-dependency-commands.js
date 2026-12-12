import {selectedScene,selectCatalogScene} from '../world/scene-snapshots.js';
import {inspectSceneDependencies,stageSceneDependency} from './scene-dependency-inspection.js';
import {prepareSceneDependencies,sceneMap,workshopSourceKey,sceneDigest} from './scene-dependencies.js';
import {resolveWorkshopPackage} from './workshop-package.js';
import {displayCost,selectionCost} from './workshop-selection.js';
import {meshPreview} from './workshop-mesh-preview.js';
import {openMinimapPinControls} from './minimap-pin-controls.js';
import {minimapPins} from './minimap-pins.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const names={map:'Map',layout:'Layout',component:'Movement',workshop:'Plate',pins:'Pins',
  recording:'Recording',historical:'History',collision:'Sweep','collision-layout':'Terrain',manifest:'Manifest'};
const label=row=>(row.error?'! ':'')+names[row.kind]+' · '+row.id;
const short=value=>String(value??'unrecorded').slice(0,12);
const size=8;

// A file with a missing asset can be inspected and repaired without selecting
// the file or displacing the active map. Only Save creates a working revision.
export function openSceneDependencies(ctx,{candidate,owner,catalog,back,message=''}){
  const original=candidate.branch;
  let scene=original,changes=[],rows;
  const owned=()=>selectedScene()===owner;
  const current=()=>ctx.currentVisit?.()??(()=>true);
  const pins=ctx.minimapPins??minimapPins;
  function show(page){
    if(!owned())return;
    let here;
    const guard=run=>()=>{if(owned() && here?.())return run();};
    ctx.show({...page,items:page.items.map(item=>({...item,run:guard(item.run)})),back:guard(page.back)});
    here=current();
  }
  function page(id,title,items,back,description='',offset=0){
    const go=start=>page(id,title,items,back,description,start);
    const keys=items.slice(offset,offset+size);
    if(offset>0)keys.push(key('previous','Previous group',()=>go(offset-size)));
    if(offset+size<items.length)keys.push(key('next','More entries',()=>go(offset+size)));
    if(items.length>size*2)keys.push(key('jump','Go to group',()=>{
      const total=Math.ceil(items.length/size);let editing;
      ctx.edit('Group 1–'+total,String(1+offset/size),text=>{
        if(!owned() || !editing())return;
        if(!/^\d+$/.test(text) || Number(text)<1 || Number(text)>total)throw Error('Choose a listed group.');
        go((Number(text)-1)*size);
      },()=>{if(owned() && editing())go(offset);});
      editing=current();
    }));
    const group=items.length>size?' · '+(1+offset/size)+' / '+Math.ceil(items.length/size):'';
    show({id,title:title+group,description,items:keys,back});
  }
  function refresh(){
    const movement=ctx.game?.getMovementSource?.();
    let library=[];
    try{library=ctx.movementLibrary?.list()??[];}catch{/* The snapshot remains readable without a device library. */}
    rows=inspectSceneDependencies(scene,{movement,library});
    home();
  }
  function home(){
    const issues=rows.filter(row=>row.error),geometry=rows.filter(row=>row.kind==='collision'||row.kind==='collision-layout');
    const sources=rows.filter(row=>row.kind!=='collision'&&row.kind!=='collision-layout');
    const items=[key('sources','Inspect sources · '+sources.length,()=>list('Sources',sources))];
    if(issues.length)items.push(key('issues','Unavailable or changed · '+issues.length,()=>list('Unavailable or changed',issues)));
    if(geometry.length)items.push(key('geometry','Recorded geometry · '+geometry.length,()=>list('Recorded geometry',geometry)));
    if(changes.length)items.push(key('save-revision','Save new scene revision',save),
      key('discard','Discard replacements',()=>{scene=original;changes=[];refresh();}));
    items.push(key('back','Back to Saved work',back));
    show({id:'scene-dependencies',title:'Scene dependencies',back,items,
      description:[candidate.name??candidate.filename,'Tick '+scene.session.tick,changes.length?'Staged · '+changes.join(', '):message,
        issues.length?issues[0].error:'All recorded references available.',
        'Inspection leaves the live scene and recording unchanged.'].filter(Boolean).join('\n')});
  }
  function list(title,items,offset=0){
    page('scene-reference-list',title,items.map((r,i)=>key('entry-'+i,label(r),
      ()=>detail(r,()=>list(title,items,Math.floor(i/size)*size)))),home,'',offset);
  }
  function detail(row,up){
    const again=()=>detail(row,up),kind=row.kind,items=[];
    const trace=Boolean(scene.sharedPlate?.nativeRecording?.details?.length);
    if(kind==='map'||kind==='layout'||kind==='recording'){
      items.push(key('playback','Open saved recording',async()=>{
        const here=current(),snapshot=scene;
        await prepareSceneDependencies(snapshot);
        const {openRecording}=await import('./saved-scene-playback.js');
        if(owned() && here())openRecording(ctx,snapshot,again);
      },kind==='map'&&Boolean(row.error)));
    }
    if(trace && ['recording','historical','collision','collision-layout'].includes(kind)){
      items.push(key('analysis','Inspect movement evidence',async()=>{
        const here=current();
        const {openNativeAnalysis}=await import('./native-analysis-commands.js');
        if(owned() && here())openNativeAnalysis(ctx,scene,again,owned,row.tick??null);
      }));
    }
    if(kind==='component' && row.source)items.push(key('component','Inspect movement source',async()=>{
      const here=current();
      const {openMovementVariants}=await import('./movement-variant-commands.js');
      if(owned() && here())openMovementVariants(ctx,again,window,row.source);
    }));
    if(kind==='pins' && row.source)items.push(key('pins','Inspect saved pins',()=>{
      const {mapId,pins,angle}=row.source;
      openMinimapPinControls({store:{forMap:()=>pins,angle:()=>angle},readOnly:true,
        pose:()=>({mapId}),show:ctx.show,back:again,onError:ctx.toast,isActive:owned});
    }));
    if(kind==='workshop' && row.source)items.push(key('plate','Inspect saved plate',()=>plate(row.source,again)));
    if(kind==='map' && row.error)items.push(key('replace','Use installed map revision',()=>review(row,null,again)));
    if(kind==='component' && ctx.game?.getMovementSource)items.push(
      key('replace','Use equipped movement',()=>review(row,ctx.game.getMovementSource(),again)));
    if(kind==='pins')items.push(key('replace','Use device pins for '+row.id,
      ()=>review(row,pins.exportSet(sceneMap(scene.app)),again)));
    if(kind==='workshop' && ctx.workshop)items.push(key('replace','Choose workshop replacement',()=>{
      const choices=ctx.workshop.projectedPackages();
      page('scene-plate-choices','Workshop replacements',choices.map((entry,i)=>key('plate-'+i,
        entry.packet.document.name+' · '+workshopSourceKey(entry)+' · '+short(sceneDigest(entry)),()=>review(row,entry,again))),
        again,choices.length?'Only the new working revision will change.':'No projected device plates.');
    }));
    items.push(key('back','Back to list',up));
    show({id:'scene-reference',title:label(row),back:up,items,
      description:[row.error,'Revision · '+(row.revision??'unrecorded'),row.detail].filter(Boolean).join('\n')});
  }
  function plate(source,up){
    const doc=resolveWorkshopPackage(source.packet),cost=selectionCost(doc,doc.placements.map(p=>p.id));
    const placements=new Map();
    for(const p of doc.placements){
      if(!placements.has(p.item))placements.set(p.item,[]);
      placements.get(p.item).push(p);
    }
    const parts=doc.items.flatMap(item=>item.parts.map((part,position)=>({item,part,position})));
    const index=offset=>page('workshop-cost',doc.name,parts.map(({item,part,position},i)=>
      key('part-'+i,(placements.has(item.id)?'Placed · ':'Library · ')+item.name+' · '+item.id+' / '+(position+1)+
        ' · '+part.asset+(part.detail?' + detail':''),()=>preview(i))),up,displayCost(cost),offset);
    function preview(i,detail=false,plane=0){
      const {part,item}=parts[i],mesh=detail?part.detail:part.mesh;
      const up=()=>index(Math.floor(i/size)*size);
      const view=mesh?meshPreview(document,mesh,plane):null;
      const items=[];
      if(mesh)items.push(key('plane','Change drawing plane',()=>preview(i,detail,(plane+1)%3)));
      if(part.detail)items.push(key('detail',detail?'Physical mesh':'Detail mesh',()=>preview(i,!detail,plane)));
      const placed=placements.get(item.id)??[];
      if(placed.length)items.push(key('placements','Source placements · '+placed.length,()=>{
        const again=()=>preview(i,detail,plane);
        page('workshop-sources','Source placements',placed.map((p,j)=>
          key('placement-'+j,p.id+' · '+[p.x,p.y,p.z].join(' ')+' · '+p.turn+' turns',again)),again,'X height Z · quarter-turns');
      }));
      items.push(key('back','Back to plate',up));
      show({id:'workshop-mesh',title:item.name+' · '+(detail?'detail':'base'),back:up,content:view?.content,items,
        description:[item.id,part.asset,mesh?view.caption+' · '+mesh.vertices.length+' vertices · '+mesh.faces.length+
          (mesh.faces.length===1?' face':' faces'):'',
          part.size?'Dimensions · '+part.size.join(' × '):'',part.rise?'Rise · '+part.rise.join(' '):''].filter(Boolean).join('\n')});
    }
    index(0);
  }
  function review(row,value,up){
    const next=stageSceneDependency(scene,row,value),m=next.dependencies;
    const revision=row.kind==='workshop'?sceneDigest(value):row.kind==='map'?m.environment.revision:
      row.kind==='pins'?m.pinReferences.revision:m.movement.revision;
    const target=row.kind==='workshop'?workshopSourceKey(value):row.kind==='component'?m.movement.id:row.id;
    show({id:'scene-replacement',title:'Review replacement',back:up,
      description:[label(row)+' · '+(row.revision??'missing'),target+' · '+revision,
        'The change applies to a new scene revision. Historical movement evidence stays unchanged.'].join('\n'),
      items:[key('stage','Stage replacement',()=>{
        scene=next;changes.push(row.id+' → '+target+' · '+short(revision));refresh();
      },revision===row.revision&&!row.error),key('cancel','Cancel',up)]});
  }
  function save(){
    const source=scene;
    let editing;
    const title=(candidate.name??candidate.filename??'Scene').replace(/\.json$/i,'').slice(0,64);
    ctx.edit('New revision name',title+' · revision',async name=>{
      if(!owned() || !editing())return;
      await prepareSceneDependencies(source);
      if(!owned() || !editing())return;
      const text=JSON.stringify(source);
      if(new Blob([text]).size>36e6)throw Error('The snapshot exceeds 36 MB.');
      const {filename,text:bytes,id,version,sourceId}=candidate;
      const row=await catalog().save({name,text,sourceId,original:{filename,text:bytes},
        revisionOf:id?{id,version}:undefined});
      if(!owned() || !editing())return;
      selectCatalogScene({filename,text:bytes,...row});
      back('Saved '+row.name+' · r'+row.version+' · Resume to enter');
    },()=>{if(owned() && editing())home();});
    editing=current();
  }
  refresh();
}
