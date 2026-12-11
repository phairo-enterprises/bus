import {openSavedDriveViewer} from './pass-app-trail-viewer.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});

const pending=new WeakMap();

export async function openSavedDrivePage(ctx,group,back,extraActions){
  const {trip,segment}=group.observed??group.replay;
  const title='Drive '+trip.slice(0,8)+' · segment '+segment;
  const visit=ctx.currentVisit?.(),load=new AbortController();
  pending.get(ctx)?.abort();
  pending.set(ctx,load);
  const current=()=>!load.signal.aborted && (!visit || visit());
  if(!visit)ctx.show({id:'passapp-replay-loading',title,description:'Reading retained samples…',
    items:[],back,onClose:()=>load.abort()});
  let viewer;
  try{
    viewer=await openSavedDriveViewer(group,load.signal,visit);
  }catch(error){
    if(!current())return;
    ctx.show({id:'passapp-replay-error',title,description:error.message,
      items:[key('retry','Retry viewer',()=>openSavedDrivePage(ctx,group,back,extraActions))],back});
    return;
  }finally{
    if(pending.get(ctx)===load)pending.delete(ctx);
  }
  if(!current()){viewer.dispose();return;}
  const turn=Math.PI/12;
  const items=[key('play','Play / pause',viewer.toggle,!viewer.canStep),
    key('previous','Previous sample',viewer.previous,!viewer.canStep),key('next','Next sample',viewer.next,!viewer.canStep),
    key('orbit-left','Orbit left',()=>viewer.orbit(-turn,0)),key('orbit-right','Orbit right',()=>viewer.orbit(turn,0)),
    key('orbit-up','Orbit up',()=>viewer.orbit(0,turn)),key('orbit-down','Orbit down',()=>viewer.orbit(0,-turn)),
    key('zoom-in','Zoom in',()=>viewer.zoom(1.25)),key('zoom-out','Zoom out',()=>viewer.zoom(1/1.25)),
    key('fit','Fit recording',viewer.fit),...extraActions];
  ctx.show({id:'passapp-replay',title,content:viewer.element,items,back,onClose:viewer.dispose,
    description:group.observed?.sources?.join(' · ')});
}
