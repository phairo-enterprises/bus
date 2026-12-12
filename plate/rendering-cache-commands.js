const bytes=value=>Number.isSafeInteger(value)?value.toLocaleString()+' B':'unknown';
const count=(value,unit)=>value+' '+unit+(value===1?'':'s');
const labels={geometry:'Geometry',textures:'Textures',surfaces:'View surfaces',targets:'Other targets',
  panoramas:'Panoramas',snapshots:'Plate snapshots',minimap:'Minimap and dock',comparisons:'Comparisons'};
const expired='The rendered layout changed. Refresh the cache report.';

function describe(report){
  const {groups,views,pending}=report;
  const lines=[count(views,'active renderer')+'. Each shared backing buffer, source image or target is counted once.'];
  for(const [id,title] of Object.entries(labels)){
    const g=groups[id];
    lines.push(title+' · '+bytes(g.bytes)+' in buffers and packages, '+bytes(g.estimated)+' estimated pixel storage'+
      (g.unknown?' · '+g.unknown+' unknown sizes':''));
  }
  lines.push(report.geometryCount+' geometries · '+report.targetCount+' targets · '+report.unknownDepth+' unknown depth sizes',
    report.surveys+' terrain surveys · '+report.cells+' cells · '+report.slabs+' slab IDs',
    report.queries+' retained minimap queries · '+report.parts+' parts · '+report.fragments+' selected fragments',
    pending.readbacks+' pending readbacks · '+bytes(pending.readbackBytes)+
      ' within '+bytes(pending.bytes)+' reserved for '+pending.count+' optional copies',
    'Shared copy limit · '+pending.maxJobs+' jobs and '+bytes(pending.maxBytes)+' · '+pending.deferred+' deferred attempts',
    'Pixel estimates use RGBA8 and known depth formats. Device and JS heap usage are unknown.',
    report.comparisonTracking?'Observed comparison images may include work awaiting collection.':'Retained comparison storage is unknown.');
  return lines.join('\n');
}

export async function openRenderingCaches(ctx,back,note=''){
  const refresh=message=>openRenderingCaches(ctx,back,message);
  function page(spec){
    let current;
    const guarded=run=>()=>{if(current?.())return run();};
    ctx.show({...spec,back:guarded(spec.back),
      items:spec.items.map(item=>({...item,run:guarded(item.run)}))});
    current=ctx.currentVisit();
  }
  function showAllocations(){
    page({id:'rendering-allocations',title:'Cross-view allocations',description:describe(ctx.renderingAllocations()),
      items:[{id:'refresh',label:'Refresh',run:showAllocations}],back:()=>refresh()});
  }
  const common=[
    {id:'allocations',label:'Cross-view allocations',run:showAllocations},
    {id:'refresh',label:'Refresh cache report',run:()=>refresh()}
  ];
  const cache=ctx.renderingCache();
  if(!cache){
    page({id:'rendering-caches',title:'Rendering caches',back,description:note||'No current rendered layout.',items:common});
    return;
  }
  function confirm(id,title,description,action){
    let current;
    const cancel=()=>refresh();
    page({id:'confirm-rendering-cache',title,description,back:cancel,items:[
      {id:'cancel',label:'Cancel',run:cancel},
      {id:'confirm-'+id,label:title,run:async()=>{
        if(!current())return;
        if(!cache.current())return refresh(expired);
        try{
          const result=await action(()=>current() && cache.current());
          if(current())return refresh(result);
        }catch(error){if(current())return refresh(error.message);}
      }}
    ]});
    current=ctx.currentVisit();
  }
  const p=cache.panorama,s=cache.snapshots;
  function report(stored,reading){
    let current;
    const archive=p.archive;
    const items=[],lines=[note,'Map '+cache.mapId+' · '+cache.storage.format,
      count(p.residentFaces??p.faces,'resident face')+' · '+p.residentPixels+' panorama pixels',
      count(archive.entries,'temporary record')+' · '+bytes(archive.blobBytes)+' in known blobs'+
        (archive.unknown?' · '+archive.unknown+' sizes pending or unknown':''),
      s?count(s.views,'plate snapshot')+' · '+s.pixels+' pixels':'Plate snapshots unavailable for this renderer',
      reading?'Reading stored panorama usage…':stored?
        count(stored.faces,'stored face')+' · '+bytes(stored.bytes)+' charged to this layout · '+count(stored.pending,'pending write')+'\n'+
        bytes(stored.total)+' charged across layouts of '+bytes(stored.limit)+' allowed':
        'Stored panorama usage unknown. Removal unavailable.',
      'Disk usage is unknown. Documents, recordings, pins and comparisons are preserved.'];
    function offer(id,title,detail,action){
      items.push({id,label:title,run:()=>{
        if(!current())return;
        if(!cache.current())return refresh(expired);
        return confirm(id,title,detail,action);
      }});
    }
    offer('panorama','Rebuild current panorama',
      'Release the current view’s resident faces and temporary archive. The next draws can restore stored images or capture fresh ones.',()=>{
        cache.clearPanorama();cache.repaint();return 'Panorama released. A fresh draw was requested.';
      });
    if(s)offer('snapshots','Rebuild plate snapshots',
      'Release plate snapshot targets for this view. Visible plates can be captured again from their geometry.',()=>{
        cache.clearSnapshots();cache.repaint();return 'Plate snapshots released. A fresh draw was requested.';
      });
    if(stored)offer('stored','Remove stored panorama',
      'Remove stored panorama copies and queued writes for this layout and renderer format only. Current drawings remain usable. New captures may be stored again.',
      async allowed=>{
        const result=await cache.storage.remove(allowed);
        return 'Removed '+count(result.faces,'stored face')+' · '+bytes(result.bytes)+' cache charge · '+count(result.pending,'queued write')+' canceled.';
      });
    page({id:'rendering-caches',title:'Rendering caches',description:lines.filter(Boolean).join('\n'),
      items:[...items,...common],back});
    current=ctx.currentVisit();
    return current;
  }
  const current=report(null,true);
  let stored;
  try{stored=await cache.storage.inspect();}catch{/* Device storage is optional. */}
  if(!current())return;
  if(cache.current())report(stored,false);
  else page({id:'rendering-caches',title:'Rendering caches',description:expired,items:common,back});
}
