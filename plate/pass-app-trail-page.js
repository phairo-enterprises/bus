import {longSegment} from './pass-app-trail-load.js';
import {localDrivers} from './pass-app-driver.js';
import {openSavedDriveViewer} from './pass-app-trail-viewer.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});

const pending=new WeakMap();

// Keep the preview selected after a manual scroll. Native bars can use
// enough of the reading area to clip an otherwise fitting receipt.
function positionReceipt(receipt,previousTop){
  const panel=receipt.parentElement;
  if(!panel)return;
  const limit=panel.scrollHeight-panel.clientHeight;
  const follow=previousTop===undefined || panel.scrollTop+1>=Math.min(previousTop,limit);
  receipt.removeAttribute('data-fit-receipt');
  if(receipt.offsetHeight>panel.clientHeight)receipt.setAttribute('data-fit-receipt','');
  if(!follow)return previousTop;
  panel.scrollLeft=0;
  panel.scrollTop=receipt.offsetTop;
  return panel.scrollTop;
}

export async function openSavedDrivePage(ctx,group,back,extraActions,range=longSegment(group)?{}:null,selection={}){
  const {trip,segment}=group.observed??group.replay;
  // The raw export covers the whole local trip, even if the preview is
  // paged or unavailable. Keep the existing command ID and custom bindings.
  let receipt,receiptTop;
  const refit=()=>{receiptTop=positionReceipt(receipt,receiptTop);};
  const originals=extraActions.filter(action=>action.id==='export-observations').map(action=>({
    ...action,run:()=>action.run(()=>!returning && !pending.has(ctx),message=>{
      receipt.textContent=message;receipt.hidden=false;
      receiptTop=positionReceipt(receipt);
      receipt.ownerDocument?.defaultView?.addEventListener('resize',refit);
    })
  }));
  const title=(group.label?.name?group.label.name+' · ':'')+'Drive '+trip.slice(0,8)+' · segment '+segment;
  const visit=ctx.currentVisit?.(),load=new AbortController();
  pending.get(ctx)?.abort();
  pending.set(ctx,load);
  const current=()=>!load.signal.aborted && (!visit || visit());
  const open=options=>openSavedDrivePage(ctx,group,back,extraActions,options,selection);
  // The current face remains mounted until the asynchronous drive list arrives.
  // Back must retire its reads, bookmark jumps and any unreleased contacts now.
  let returning=false;
  function show(page){
    if(originals.length){
      receipt=document.createElement('p');
      receipt.hidden=true;receipt.setAttribute('role','status');receipt.style.lineHeight='1.1';
      page.content??=receipt;
    }
    const items=page.items.map(item=>({...item,run:(...args)=>{
      if(!returning)return item.run(...args);
    }}));
    ctx.show({...page,items,onClose:()=>{
      receipt?.ownerDocument?.defaultView?.removeEventListener('resize',refit);
      page.onClose?.();
    },back:async()=>{
      if(returning)return;
      returning=true;
      pending.get(ctx)?.abort();
      try{return await back();}
      finally{returning=false;}
    }});
    // Preserve the mounted viewer and its clock. Keep export guidance on
    // the keyboard page, including when the segment preview failed.
    if(receipt && page.content!==receipt)page.content.parentElement?.append(receipt);
  }
  if(!visit)show({id:'passapp-replay-loading',title,
    items:[],onClose:()=>load.abort()});
  let viewer;
  try{
    viewer=await openSavedDriveViewer(group,load.signal,visit,range,
      {selection,navigate:open,loading:()=>returning||pending.has(ctx)});
  }catch(error){
    if(!current())return;
    show({id:'passapp-replay-error',title,description:error.message,
      items:[key('retry','Retry viewer',()=>open(range)),
        key('first','First range',()=>open()),...originals]});
    return;
  }finally{
    if(pending.get(ctx)===load)pending.delete(ctx);
  }
  if(!current()){viewer.dispose();return;}
  const turn=Math.PI/12;
  const window=viewer.rangeInfo;
  const samples=window?.fitted?'fitted samples':'originals';
  const ranges=window?[
    key('previous-range','Previous 512 '+samples,()=>open({offset:window.start-1,reverse:true}),window.start<=window.first),
    key('next-range','Next 512 '+samples,()=>open({offset:window.end+1}),window.end>=window.last),
    key('find-offset',window.fitted?'Go to fitted offset':'Go to original offset',()=>ctx.edit('Absolute offset · '+window.first+'–'+window.last,String(window.start),value=>{
      const offset=Number(value);
      if(!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(offset) || offset<window.first || offset>window.last)
        throw Error('Enter an offset in the retained range.');
      return open({offset,exact:true});
    },()=>open(range))),
    key('full-segment','Open complete segment and simulation',()=>open(null))
  ]:longSegment(group)?[key('ranges',group.observed?'Browse original ranges':'Browse fitted ranges',()=>open({}))]:[];
  const items=[key('play',window?'Play / pause range':'Play / pause',viewer.toggle),
    ...(ctx.openLATrail?[key('replay-la','Replay in LA',()=>{
      const active=ctx.currentVisit();
      return ctx.openLATrail(group,()=>!returning && !pending.has(ctx) && active());
    })]:[]),
    ...originals,...ranges,
    key('previous','Previous sample',viewer.previous),key('next','Next sample',viewer.next),
    key('orbit-left','Orbit left',()=>viewer.orbit(-turn,0)),key('orbit-right','Orbit right',()=>viewer.orbit(turn,0)),
    key('orbit-up','Orbit up',()=>viewer.orbit(0,turn)),key('orbit-down','Orbit down',()=>viewer.orbit(0,-turn)),
    key('zoom-in','Zoom in',()=>viewer.zoom(1.25)),key('zoom-out','Zoom out',()=>viewer.zoom(1/1.25)),
    key('fit','Fit recording',viewer.fit),
    key('filter-boundaries','Boundary filter',viewer.inspector.filter),
    key('previous-boundary','Previous boundary',()=>viewer.inspector.boundary(-1)),
    key('next-boundary','Next boundary',()=>viewer.inspector.boundary(1)),
    key('inspect-evidence','Inspect source lineage',viewer.inspector.inspect),
    key('previous-mismatch','Previous CMC mismatch',()=>viewer.inspector.mismatch(-1)),
    key('next-mismatch','Next CMC mismatch',()=>viewer.inspector.mismatch(1)),
    ...(window?.fitted?[]:[key('bookmark','Bookmark sample',viewer.marks.sample),
    key('start-interval','Start interval',viewer.marks.begin),
    key('save-interval','Save interval',viewer.marks.finish),
    key('previous-bookmark','Previous bookmark',()=>viewer.marks.browse(-1)),
    key('next-bookmark','Next bookmark',()=>viewer.marks.browse(1)),
    key('export-interval','Export interval excerpt',viewer.excerpt),
    key('loop','Loop interval on / off',()=>viewer.marks.repeat())]),
    ...(window?[]:[...localDrivers.map(driver=>key(driver.id,driver.label,()=>viewer.choose(driver.id))),
    key('forecast','Show forecast',viewer.showForecast),
    key('late-observations','Import delayed samples',viewer.importLate),
    key('score-forecast','Score retained prediction',viewer.analysis.score),
    key('compare-drivers','Compare and save drivers',viewer.analysis.compare),
    key('read-comparison','Open next comparison',viewer.analysis.reopen),
    key('older-forecast','Previous prediction',()=>viewer.history(-1)),
    key('newer-forecast','Next prediction',()=>viewer.history(1))]),...extraActions.filter(action=>action.id!=='export-observations')];
  show({id:'passapp-replay',title,content:viewer.element,items,onClose:viewer.dispose,
    description:[trip+'/'+segment,group.label?.notes,group.observed?.sources?.join(' · ')].filter(Boolean).join('\n')});
}
