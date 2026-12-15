// Local display metres. Match the existing car's forward/right convention.
// No geolocation, street inference, upload or recording write.
import {cityView,overview,viewport} from './la-map.js';

export function createLAPath(){
  let start={...cityView,source:'local'},trip,points=[],anchor,version=0;
  function observe(input){
    if(!input || typeof input.trip!=='string' || !Number.isSafeInteger(input.segment))return false;
    const {segment,sample}=input;
    if(!sample || ![sample.tMs,sample.xMm,sample.yMm].every(Number.isSafeInteger))return false;
    if(trip!==input.trip){
      if(trip!==undefined)start={...cityView,source:'local'};
      trip=input.trip;points=[];anchor=null;version++;
    }
    const last=points.at(-1);
    if(last && (segment<last.segment || (segment===last.segment && sample.tMs<=last.tMs)))return false;
    // A new recording segment has no measured connector to the previous one.
    const move=last?.segment!==segment;
    if(move)anchor={forward:sample.xMm,right:sample.yMm,x:last?.x??0,y:last?.y??0};
    points.push({x:anchor.x+(sample.yMm-anchor.right)/1000,y:anchor.y-(sample.xMm-anchor.forward)/1000,
      segment,tMs:sample.tMs,move});
    return true;
  }
  return {
    observe,
    place(x,y){
      if(!Number.isFinite(x)||!Number.isFinite(y))return false;
      start={x,y,source:'manual'};version++;return true;
    },
    get start(){return start;},get points(){return points;},get version(){return version;},
    position(p=points.at(-1)){return {x:start.x+(p?.x??0),y:start.y+(p?.y??0)};}
  };
}

export function mountLAStart(host,path,changed){
  const doc=host.ownerDocument,screen=doc.createElement('canvas'),base=doc.createElement('canvas');
  screen.id='la-start-map';
  screen.setAttribute('aria-label','Los Angeles · Tap map to set start');
  host.append(screen);
  const paint=screen.getContext('2d'),track=base.getContext('2d',{alpha:false});
  let v,size='',drawn=0,version=-1;
  function refresh(){
    const w=screen.clientWidth,h=screen.clientHeight;
    if(!w || !h)return;
    if(size!==w+'x'+h || version!==path.version){
      size=w+'x'+h;version=path.version;drawn=0;
      screen.width=base.width=w*2;screen.height=base.height=h*2;
      track.scale(2,2);paint.scale(2,2);
      v=viewport(w,h,cityView.x,cityView.y,Math.min(w/72000,h/69000));
      overview(track,v);
      track.lineCap='round';track.lineWidth=2;track.strokeStyle='#a1ffe4';
      track.beginPath();track.arc(v.X(path.start.x),v.Y(path.start.y),7,0,Math.PI*2);track.stroke();
    }
    const points=path.points;
    if(drawn<points.length){
      track.beginPath();
      for(let i=Math.max(0,drawn-1);i<points.length;i++){
        const p=points[i],xy=path.position(p),x=v.X(xy.x),y=v.Y(xy.y);
        if(p.move || i<drawn)track.moveTo(x,y);else track.lineTo(x,y);
      }
      track.stroke();drawn=points.length;
    }
    paint.drawImage(base,0,0,w,h);
    const p=path.position();
    paint.beginPath();paint.arc(v.X(p.x),v.Y(p.y),5,0,Math.PI*2);
    paint.fillStyle='#89ffe2';paint.fill();paint.strokeStyle='#041429';paint.lineWidth=1.5;paint.stroke();
  }
  screen.addEventListener('click',event=>{
    if(!v)return;
    const rect=screen.getBoundingClientRect();
    const u=(event.clientX-rect.left)/rect.width,t=(event.clientY-rect.top)/rect.height;
    if(!(u>=0&&u<=1&&t>=0&&t<=1))return;
    event.stopPropagation();
    path.place(v.x+(u-.5)*v.w/v.s,v.y+(t-.5)*v.h/v.s);
    refresh();changed();
  });
  const resize=new ResizeObserver(refresh);
  resize.observe(screen);refresh();
  return {refresh,close(){resize.disconnect();screen.remove();}};
}
