// The cabinet owns only display placement. Local samples and archived
// clocks remain independent of controls, camera, and vehicle movement.
import {cityView,overview,viewport} from './la-map.js';
export {createLAPath} from './la-routes.js';

const mint='#89ffe2',gold='#fecc76',blue='#65d9e6';

// Attach the city and its independent route clocks to the cabinet's own face.
// The backing canvas is never attached to the page or used for input.
export function mountLAStart(host,path,changed,{notify,ghost,resume=[]}={}){
  const doc=host.ownerDocument,win=doc.defaultView;
  const base=doc.createElement('canvas'),track=base.getContext('2d',{alpha:false});
  const screens=new Set(),layers=path?[{path}]:[];
  let active=layers[0],view,previousSize='',dirty=true,raf=null,closed=false,mode='start';
  function caption(){
    const kind=active?.ghost?(active.path.fitted?'Fitted':'Recorded'):'LA VT';
    const hint=mode==='finish'?'Tap map to set finish':
      active?.path.start.source==='manual'?'Manual start':'Tap map to set start';
    return kind+' · '+hint;
  }
  function choose(layer){
    active=layer;mode='start';dirty=true;refresh();changed();
  }
  function recording(next){
    let layer=layers.find(item=>item.ghost?.id===next.id);
    if(layer){
      next.path.copyPlacement(layer.path);
      layer.ghost=next;layer.path=next.path;
      // A reopened recording can grow while retaining the same placement.
      // Its bounds must be computed from the replacement points.
      layer.version=undefined;
    }else{
      layer={ghost:next,path:next.path};layers.push(layer);
    }
    return layer;
  }
  function add(next){choose(recording(next));}
  function marker(ctx,x,y,color,r,filled=true){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(filled){ctx.fillStyle=color;ctx.fill();}
    ctx.strokeStyle=filled?'#041429':color;ctx.lineWidth=filled?1.5:2;ctx.stroke();
  }
  function drawLine(layer){
    const route=layer.path,points=route.points;
    if(!layer.drawn){
      marker(track,view.X(route.start.x),view.Y(route.start.y),layer.color,7,false);
    }
    if(layer.drawn>=points.length)return;
    track.strokeStyle=layer.color;track.lineWidth=layer===active?2.5:1.75;
    track.beginPath();
    for(let i=Math.max(0,layer.drawn-1);i<points.length;i++){
      const p=points[i],xy=route.position(p),x=view.X(xy.x),y=view.Y(xy.y);
      if(p.move || i<layer.drawn)track.moveTo(x,y);else track.lineTo(x,y);
    }
    track.stroke();layer.drawn=points.length;
  }
  function suspend(){
    if(raf!==null)win.cancelAnimationFrame(raf);
    raf=null;
    for(const layer of layers)layer.ghost?.suspend();
  }
  function animate(now){
    raf=null;
    if(closed || doc.hidden || !screens.size){suspend();return;}
    draw(now);
  }
  function draw(now){
    const markers=[];
    let running=false;
    for(const layer of layers){
      const sample=layer.ghost?.frame(now);
      const p=sample?sample.marker:layer.path.position();
      if(p)markers.push([view.X(p.x),view.Y(p.y),layer.color,layer===active?5:4]);
      if(sample?.playing)running=true;
    }
    for(const texture of screens){
      const paint=texture.image.getContext('2d');
      paint.save();
      paint.setTransform(texture.image.width/view.w,0,0,texture.image.height/view.h,0,0);
      paint.drawImage(base,0,0,view.w,view.h);
      for(const mark of markers)marker(paint,...mark);
      paint.restore();
      texture.needsUpdate=true;
    }
    if(running && raf===null)raf=win.requestAnimationFrame(animate);
  }
  function canFinish(){
    const last=active?.path.points.at(-1);
    return Boolean(last && (last.x||last.y));
  }
  function refresh(){
    if(closed || !active)return;
    const w=432,h=288;
    if(!screens.size || doc.hidden){suspend();return;}
    // Grow the presentation extent only when the selected placements leave
    // the recovered city overview. Never constrain a route to visible roads.
    let spanX=72000,spanY=69000;
    for(const layer of layers){
      const route=layer.path;
      if(layer.version!==route.version){
        layer.version=route.version;dirty=true;
        layer.scanned=0;
        layer.dx=Math.abs(route.start.x-cityView.x);layer.dy=Math.abs(route.start.y-cityView.y);
      }
      for(;layer.scanned<route.points.length;layer.scanned++){
        const p=route.position(route.points[layer.scanned]);
        layer.dx=Math.max(layer.dx,Math.abs(p.x-cityView.x));layer.dy=Math.max(layer.dy,Math.abs(p.y-cityView.y));
      }
      spanX=Math.max(spanX,layer.dx*2);spanY=Math.max(spanY,layer.dy*2);
    }
    const scale=Math.min((w-16)/spanX,(h-16)/spanY);
    if(scale<=0)return;
    const size=w+'x'+h+'@'+scale;
    if(previousSize!==size || dirty){
      previousSize=size;dirty=false;
      base.width=w*2;base.height=h*2;track.scale(2,2);
      view=viewport(w,h,cityView.x,cityView.y,scale);
      overview(track,view);
      track.lineCap='round';
      for(const layer of layers){
        layer.drawn=0;
        layer.color=!layer.ghost?mint:layer===active?gold:blue;
      }
    }
    for(const layer of layers)drawLine(layer);
    if(!canFinish())mode='start';
    draw(win.performance.now());
  }
  function place(u,v){
    if(!view || closed || !(u>=0&&u<=1&&v>=0&&v<=1))return false;
    const x=view.x+(u-.5)*view.w/view.s,y=view.y+(v-.5)*view.h/view.s;
    if(mode==='finish'){
      if(!active.path.finish(x,y)){notify?.('Choose distinct start and finish points.');return false;}
    }else active.path.place(x,y);
    refresh();changed();return true;
  }
  function unbind({target}){
    target.removeEventListener('dispose',unbind);
    screens.delete(target);
    if(!screens.size)suspend();
  }
  function connectScreen(texture){
    if(closed || screens.has(texture))return;
    screens.add(texture);texture.addEventListener('dispose',unbind);
    refresh();
  }
  doc.addEventListener('visibilitychange',refresh);
  // A lens change releases every drawing surface. Only the detached playback
  // objects return, already suspended at the last displayed source times.
  for(const prior of resume)recording(prior);
  if(ghost)active=recording(ghost);
  return {refresh,add,caption,place,connectScreen,
    recordings:()=>layers.filter(layer=>layer.ghost).map(layer=>layer.ghost),
    get mode(){return mode;},
    get canFinish(){return canFinish();},
    setMode(value){
      if(closed || (value!=='start' && !(value==='finish' && canFinish())))return;
      mode=value;changed();
    },
    choices(){
      let n=0;
      return layers.map(layer=>({
        label:layer.ghost?(layer.path.fitted?'Fit ':'Replay ')+(++n):'Car',
        selected:active===layer,
        pick:()=>{if(!closed && layers.includes(layer))choose(layer);}
      }));
    },
    toggle(){if(!closed && active?.ghost){active.ghost.toggle();refresh();}},
    get recorded(){return layers.some(layer=>layer.ghost);},
    get selectedReplay(){return Boolean(active?.ghost);},
    addCar(route){
      if(closed || !route)return;
      let car=layers.find(layer=>!layer.ghost);
      if(!car){car={path:route};layers.push(car);}
      choose(car);
    },
    removeCar(){
      const at=layers.findIndex(layer=>!layer.ghost);
      if(at<0 || layers.length<2)return;
      const [car]=layers.splice(at,1);
      if(active===car)choose(layers[0]);
      else{
        // Losing a parked placeholder must leave the selected replay and
        // the pending endpoint edit intact.
        dirty=true;refresh();changed();
      }
    },
    close(){
      closed=true;suspend();
      for(const texture of screens)unbind({target:texture});
      doc.removeEventListener('visibilitychange',refresh);
      layers.length=0;active=null;
    }
  };
}
