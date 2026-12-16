import {PLATE_SCALE as S,PLATE_HZ} from './plate-movement.js';
import {reachBody} from './rat-course/challenges/programs.js';
import {focusSeat,followStart,startTicks} from './rat-race-start.js';

const sq=(x,y,z)=>x*x+y*y+z*z;
const horizon=PLATE_HZ/2;
const stationary=(a,b)=>sq(a.x-b.x,a.y-b.y,a.z-b.z);

// Distance at closest approach during a tick, including both endpoints.
// Body positions are fixed-point foot coordinates. Equal radius means the
// same relative vector between centers, including on slopes and in flight.
export function sweptDistance2(a,endA,b,endB){
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;
  const dx=endA.x-endB.x-x,dy=endA.y-endB.y-y,dz=endA.z-endB.z-z;
  const k=sq(dx,dy,dz),dot=-(x*dx+y*dy+z*dz);
  if(dot<=0)return sq(x,y,z);
  if(dot>=k)return stationary(endA,endB);
  return sq(x,y,z)-dot*dot/k;
}

// Resolve the first physical touch along the requested step. A close
// approach, a steering prediction or a retreat cannot fire an item.
export function touchFraction(a,endA,b,endB,radius){
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;
  const dx=endA.x-endB.x-x,dy=endA.y-endB.y-y,dz=endA.z-endB.z-z;
  const k=sq(dx,dy,dz),dot=-(x*dx+y*dy+z*dz),c=sq(x,y,z)-radius*radius;
  if(dot<=0||c<0||dot*dot<k*c)return;
  const t=c/(dot+Math.sqrt(dot*dot-k*c));
  if(t>=0&&t<=1)return t;
}

function copyBody(b){
  if(b.voidTrail||b.nookRide)return structuredClone(b);
  const copy={...b},m=b.motion;
  if(m)copy.motion={...m,samples:m.samples.slice(),pending:m.pending.slice(),followup:m.followup.slice()};
  return copy;
}

// Only movement is considered in advance. The first step is either taken
// or held at contact. Currency, items and lines see accepted movement only.
export function racePack(players,controls,onTouch,onStep){
  const width=(reachBody(players[0])+reachBody(players[1]))*S;
  const limit=width*width;
  const pairs=new Uint16Array(players.length*(players.length-1)/2);
  const field=players.map(r=>({r,pending:[],before:r.body,next:null,move:false,contact:false}));
  let clips;
  function forecast(p,n){
    const {pending,r}=p;
    while(pending.length<n){
      const prior=pending.at(-1)??r,age=prior.age+1;
      const step={age,stage:prior.stage,stuck:prior.stuck,last:prior.last,air:prior.air,body:copyBody(prior.body)};
      if(clips&&age<=startTicks&&r.number!==focusSeat)followStart(step,clips[r.number-1],age);
      else controls.advance(step,r.route,age);
      pending.push(step);
    }
    return pending[n-1].body;
  }

  function blocked(p,point,n=horizon){
    let a=p.before;
    forecast(p,n);
    for(let j=0;j<n;j++){
      const b=p.pending[j].body;
      if(sweptDistance2(a,b,point,point)<limit)return true;
      a=b;
    }
    return false;
  }

  // At a drop the driver must find a free landing from solid ground.
  // Check both arcs at the same time, including relative travel inside
  // each step. A driver with no committed jump may stay at its last foot.
  function conflict(p,q,n,m){
    const range=width+(3*(n+m)+4)*S;
    let a=p.before,b=q.before;
    if(Math.abs(a.x-b.x)>range||Math.abs(a.z-b.z)>range)return false;
    if(n)forecast(p,n);
    if(m)forecast(q,m);
    for(let j=0;j<Math.max(n,m);j++){
      const u=j<n?p.pending[j].body:a,v=j<m?q.pending[j].body:b;
      if(sweptDistance2(a,u,b,v)<limit)return true;
      a=u;b=v;
    }
    return false;
  }
  function landing(p){
    const x=p.before.x/S,z=p.before.z/S;
    // Leave room to clear the shared landing under the T and on the
    // lower strip. A jump can include more than one short surface touch.
    const clear=z<-5460&&x<240?-5465:z>=-5460&&z<-5100?-5210:-Infinity;
    for(let j=2;j<=260;j++){
      const at=forecast(p,j);
      if(at.grounded&&at.z/S>=clear)return j;
    }
    return 0;
  }
  function departure(p){
    p.flight=p.r.flight;
    if(p.flight||!p.before.grounded||p.next.grounded)return;
    const {x,z}=p.before;
    const bend=z>-4560*S&&z<-4470*S,step=z>-3450*S&&z<-3330*S;
    if(bend||step){
      // Look through the double jump on 004. On the last step include
      // the exit of the landing. Drivers further down this line keep
      // moving, so their predicted arc advances along with this one.
      const n=bend?374:landing(p)+3;
      for(const q of field){
        if(q===p||q.r.place||q.before.z<z||q.before.z-z>650*S)continue;
        if(conflict(p,q,n,n)){p.move=false;break;}
      }
    }else if(z<-5200*S||z<-5100*S&&x>=315*S||
             x<80*S&&z>-5160*S&&z<-4850*S||
             x<50*S&&z>-4840*S&&z<-4680*S||
             x>130*S&&z>-4770*S&&z<-4660*S){
      p.flight=landing(p);
    }
  }
  function departures(){
    for(const p of field)if(!p.r.place)departure(p);
    for(const p of field)if(p.flight&&!p.r.flight){
      for(const q of field){
        if(q===p||q.r.place)continue;
        const n=q.r.flight||q.r.number<p.r.number?q.flight:0;
        if(conflict(p,q,p.flight,n)){
          p.flight=0;p.move=false;break;
        }
      }
    }
    for(const p of field)if(p.flight){
      const range=width+(3*p.flight+5)*S;
      for(const q of field){
        if(!q.move||q.flight||Math.abs(p.before.x-q.before.x)>range||Math.abs(p.before.z-q.before.z)>range)continue;
        if(blocked(p,q.next,p.flight)||sweptDistance2(p.before,p.next,q.before,q.next)<limit)q.move=false;
      }
    }
  }

  function resolve(count){
    // Each pass can only remove a proposed move. Revisit earlier pairs
    // when a follower must also brake behind a newly stopped rider.
    let changed;
    do{
      changed=false;
      for(let i=0;i<count;i++){
        const key=pairs[i],p=field[key>>8],q=field[key&255];
        if(!p.move&&!q.move)continue;
        const a=p.before,b=q.before,u=p.move?p.next:a,v=q.move?q.next:b;
        const gap=sweptDistance2(a,u,b,v);
        if(gap>(85*S)**2||(p.flight||q.flight)&&gap>=limit)continue;
        const right=blocked(p,v),left=blocked(q,u);
        if(gap>=limit&&!(right&&left))continue;
        const toB=blocked(p,b),toA=blocked(q,a),trap=toB&&toA;
        const alone=sweptDistance2(a,u,b,b),other=sweptDistance2(a,a,b,v);
        const canP=p.move&&alone>=limit&&(trap||!toB||!left);
        const canQ=q.move&&other>=limit&&(trap||!toA||!right);
        if(p.move&&(!canP||canQ&&other>alone)){p.move=false;p.contact=gap<limit;changed=true;}
        if(q.move&&(!canQ||canP&&alone>=other)){q.move=false;q.contact=gap<limit;changed=true;}
      }
    }while(changed);
  }

  function contacts(count){
    if(!players.some(r=>r.carrying&&!r.place))return;
    for(let i=0;i<count;i++){
      const key=pairs[i],p=field[key>>8],q=field[key&255];
      if(p.contact)impact(p,q);
      if(q.contact)impact(q,p);
    }
    for(const p of field)if(p.hit){
      const q=p.hit;
      onTouch(p.r,p.next,q.r,q.move?q.next:q.before,p.fraction,field);
      p.hit=null;
    }
  }
  function impact(p,q){
    const t=touchFraction(p.before,p.next,q.before,q.move?q.next:q.before,width);
    if(t!==undefined&&(!p.hit||t<p.fraction)){p.hit=q;p.fraction=t;}
  }

  return function advance(recording){
    clips=recording;
    let count=0;
    for(const p of field){
      p.move=!p.r.place;p.flight=0;
      if(!p.move)continue;
      p.before=p.r.body;p.next=forecast(p,1);p.contact=false;
    }
    for(let i=0;i<field.length;i++){
      const p=field[i];if(p.r.place)continue;
      const a=p.before;
      for(let j=i+1;j<field.length;j++){
        const q=field[j];if(q.r.place)continue;
        const b=q.before;
        if(Math.abs(a.x-b.x)>90*S||Math.abs(a.z-b.z)>90*S||Math.abs(a.y-b.y)>100*S)continue;
        pairs[count++]=(i<<8)|j;
      }
    }
    departures();
    resolve(count);
    contacts(count);
    for(const p of field)if(p.move){
      Object.assign(p.r,p.pending.shift());
      p.r.flight=Math.max(0,p.flight-1);
      onStep(p.r,p.before);
    }
  };
}
