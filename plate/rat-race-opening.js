import {PLATE_HZ as hz,BASIS_SCALE} from './plate-movement.js';

// The heat owns the clock, item state and results. No independent animation
// timer can announce a start before the drivers have actually been released.
export function raceCue({phase,phaseTick}){
  if(phase==='lobby')return 'Speed Lobby';
  if(phase==='countdown')return String(Math.max(1,3-Math.floor(phaseTick/hz)));
  if(phase==='running' && phaseTick<hz*.8)return 'GO';
  if(phase==='finished' && phaseTick<2*hz)return 'Finish';
  return '';
}

// Heading is measured from +Z. The view and the subject's forward mask
// must look down the same lane. Apply only to the disposable render pose.
export function raceView(pose,{phase,phaseTick},heading=0,still=false,aspect=1,height=720){
  const {x,y,z}=pose;
  const dx=Math.sin(heading),dz=Math.cos(heading);
  // Look across the line of racers on the descent. A straight chase
  // projects the closest ball directly over the player's shell.
  const travel=phase==='finished'?1:phase==='running'?Math.min(1,phaseTick/(1.5*hz)):0;
  const gain=still?0:travel*travel*(3-2*travel);
  const swing=still ? .27 : phase==='countdown' ? .31*Math.sin(Math.PI*phaseTick/(3*hz)) : .38*gain;
  // The cinematic lens maintains its horizontal field on a tall display.
  // Bring the racer nearer so the blind area fits below the starting grid.
  const tall=Math.max(0,Math.min(1,(1-aspect)*1.9));
  const arm=238-78*tall-(26-10*tall)*gain;
  const lift=162-34*tall+gain*(24-12*tall);
  const eye={x:x-Math.sin(heading+swing)*arm,y:y-lift,z:z-Math.cos(heading+swing)*arm};
  const screen=Math.max(.56,Math.min(.765,1-(tall>.5?135:76)/Math.max(1,height)-.11));
  const radians=Math.atan2(lift-16,arm)-Math.atan((2*screen-1)*Math.tan(23*Math.PI/180)/Math.max(.28,Math.min(1,aspect)));
  const span=Math.hypot(arm*Math.sin(swing),arm*Math.cos(swing)+62);
  const target={x:x+dx*62,y:eye.y+span*Math.tan(radians),z:z+dz*62};
  // The bottom of the visible lane stays level across the window.
  // Only the render copy follows the lens. Steering is independent.
  const actor={...pose,lookX:round((target.x-eye.x)*BASIS_SCALE/span),lookZ:round((target.z-eye.z)*BASIS_SCALE/span)};
  const shot={id:'demo/rat-race',name:'Rat Race',eye,target,stand:true,adjustable:false};
  return {actor,demoCamera:{view:'director',zoom:1,shot,name:shot.name}};
}

const ink='#080821',white='#ffffff',yellow='#ffff00',teal='#00ffff',pink='#ff00ff';
const round=Math.round;
const turn=Math.PI*2;
function polygon(g,color,points){
  g.fillStyle=color;g.beginPath();
  for(const [x,y] of points)g.lineTo(round(x),round(y));
  g.closePath();g.fill();
}
function label(g,text,x,y,scale,color=white,shadow=ink){
  const glyphs=globalThis.MAXLocusText;
  g.font=9*scale+'px "Locus Bitmap"';g.textAlign='center';g.textBaseline='middle';
  // Advance includes the blank column after the final glyph.
  x=round(x+scale*.5);y=round(y);
  if(shadow){
    g.strokeStyle=shadow;glyphs.stroke(g,text,x,y);
  }
  g.fillStyle=color;glyphs.fill(g,text,x,y);
}
function ribbon(g,x,y,w,h,color){
  const a=w/2,b=h/2,d=b*.38;
  const face=(offset,tint)=>polygon(g,tint,[[x-a+d,y-b+offset],[x+a+d,y-b+offset],
    [x+a-d,y+b+offset],[x-a-d,y+b+offset]]);
  face(h*.12,color);face(0,ink);
}
function coin(g,x,y,k){
  g.save();g.translate(round(x),round(y));g.scale(k,k);
  const part=(r,color)=>polygon(g,color,[[0,-r],[r*.67,-r],[r,-r*.5],[r,r*.5],[r*.67,r],
    [-r*.67,r],[-r,r*.5],[-r,-r*.5],[-r*.67,-r]]);
  part(6,ink);part(5,'#ff8000');part(4,yellow);
  g.fillStyle=white;g.fillRect(-3,-3,2,2);
  g.fillStyle='#ff8000';g.fillRect(0,-2,1,5);
  g.restore();
}

// A single scoop dish and split banana, in the same pixel grid as the HUD.
const dish=[
  '       rr       ',
  '      rrrr      ',
  '   ww  rr  ww   ',
  '  wwwwwwwwwwww  ',
  ' pppp wwww cccc ',
  'ypppppwwwwcccccy',
  'yyppppwwwwccccyy',
  ' yypppwwwwcccyy ',
  '  yyyyyyyyyyyy  ',
  ' woooooooooooow ',
  '  wwwwwwwwwwww  ',
  '    cccccccc    ',
  '       cc       ',
  '     wccccc     '
];
const swatch={r:'#ff0000',p:pink,w:white,y:yellow,o:'#ff8000',c:teal};
function banana(g,x,y,k){
  g.save();g.translate(round(x-8*k),round(y-7*k));g.scale(k,k);
  for(const border of [1,0])for(let j=0;j<dish.length;j++)for(let i=0;i<dish[j].length;i++){
    const c=swatch[dish[j][i]];if(!c)continue;
    g.fillStyle=border?ink:c;g.fillRect(i-border,j-border,1+2*border,1+2*border);
  }
  g.restore();
}
function project(basis,p,w,h){
  if(!basis||!p)return;
  const x=p.x-basis.eye.x,y=-p.y-basis.eye.y,z=p.z-basis.eye.z;
  const dot=a=>x*a.x+y*a.y+z*a.z;
  const d=dot(basis.forward),q=basis.projection;
  if(d<=1)return;
  return [w*(1-q.offsetX+dot(basis.right)*q.x/d)/2,h*(1+q.offsetY-dot(basis.up)*q.y/d)/2,d];
}
function shunt(g,w,h,basis,item,still,icon){
  const {age,at,hits,radius}=item;
  const t=age/(hz*.55),center=project(basis,at,w,h);
  if(!center||t<0||t>=1||!hits?.length)return;
  const [x,y,depth]=center;
  if(x<-.2*w||x>w*1.2||y<-.2*h||y>h*1.2)return;
  const k=Math.min(h,w)*.003,px=h*basis.projection.y/(2*depth);
  if(px*radius<7)return;
  g.save();g.globalAlpha=Math.min(1,(1-t)*3);
  {
    const a=still?1:1-(1-t)**3;
    for(const [size,thickness,color] of [[a,.045,white],[a-.08,.095,yellow],[a-.22,.04,pink]]){
      if(size<=thickness)continue;
      const ring=[];
      for(let i=0;i<=20;i++){
        const angle=i*turn/20;
        const point=r=>project(basis,{x:at.x+r*radius*Math.cos(angle),y:at.y,z:at.z+r*radius*Math.sin(angle)},w,h);
        const inner=point(size-thickness),outer=point(size);
        if(!inner||!outer)break;
        ring.push([inner,outer]);
      }
      if(ring.length===21)polygon(g,color,[...ring.map(p=>p[0]),...ring.reverse().map(p=>p[1])]);
    }
    if(!still)for(const hit of hits){
      const other=project(basis,hit,w,h);
      if(!other||!hit.value)continue;
      const f=Math.min(1,t*1.25);
      if(f<1)coin(g,other[0]+(x-other[0])*f,other[1]+(y-other[1])*f-Math.sin(f*Math.PI)*radius*px*.85,
        Math.min(k*1.6,px*1.4));
    }
  }
  if(icon){
    const s=Math.max(1,round(Math.min(k*1.7,px*1.5)));
    banana(g,x,y-Math.max(15,px*22)-s*(still?9:7+6*t),s);
  }
  g.restore();
}
function showLogo(g,logo,x,y,width){
  if(!logo?.naturalWidth||!logo.complete)return false;
  const w=round(width),h=round(w*logo.naturalHeight/logo.naturalWidth);
  g.drawImage(logo,round(x-w/2),round(y),w,h);
  return true;
}
function opening(g,w,h,cue,state,logo,still){
  const v=Math.min(w,h),t=(state.phaseTick%hz)/hz;
  const narrow=w<h,go=cue==='GO';
  const x=round(w*.5),s=Math.max(1,Math.min(Math.floor(w/118),round(h/128)));
  const base=round((narrow ? .102 : .032)*h);
  if(cue==='Speed Lobby'||cue==='Finish'){
    const size=Math.max(1,Math.floor(Math.min(w/86,h/105)));
    const y=base+size*7;
    const span=(cue.length*6+9)*size;
    ribbon(g,x,y,span,12*size,teal);
    label(g,cue,x,y,size,white,null);
    return;
  }
  if(!go){
    const lw=Math.min(v*.32,h*.29),lh=lw*1029/1408;
    // Place the original 2023 artwork at the start only. Leave the track
    // and both corners available to the race once the countdown clears.
    if(!showLogo(g,logo,x,base,lw))label(g,'MAX! Level Madness',x,base+lh/2,Math.max(1,Math.floor(w/145)));
    const y=base+lh+7*s;
    ribbon(g,x,y,108*s,12*s,pink);
    label(g,'Rat Race',x-24*s,y,s,white,null);
    label(g,'Level 1',x+28*s,y,s,yellow,null);
  }
  const scale=Math.max(1,round(Math.min(w*.045,h*.022)*(still?1:1+Math.max(0,.22-t)*.9)));
  const y=go?h*.27:base+Math.min(v*.32,h*.29)*1029/1408+16*s+scale*4.3;
  const color=go?'#00ff00':cue==='3'?pink:cue==='2'?yellow:teal;
  label(g,cue,x,y+scale*.58,scale,ink);
  label(g,cue,x,y,scale,color);
}
function gateNumber(g,w,h,state,basis){
  const gate=state.nearGate,price=state.thresholds?.[state.gate];
  if(!gate||!Number.isSafeInteger(price))return;
  // The sign on the physical gate is 40 units wide. Repeat the actual
  // threshold above its lintel while the lettering is still subpixel.
  const at=project(basis,{x:gate.x,y:gate.y-68,z:gate.z},w,h);
  if(!at)return;
  const [x,y,depth]=at,k=Math.max(1,Math.min(round(Math.min(w,h)/200),round(h*basis.projection.y/depth)));
  if(x<18*k||x>w-18*k||y<.12*h||y>.68*h)return;
  ribbon(g,x,y,32*k,13*k,teal);
  coin(g,x-8*k,y,k*.75);
  label(g,String(price),x+5*k,y,k,yellow,null);
}
function score(g,w,h,state){
  const k=Math.max(1,round(Math.min(w/145,h/192)));
  const gap=round(Math.max(7*k,Math.min(w,h)*.035));
  const y=gap+7*k;
  if(Number.isSafeInteger(state.coins)){
    const value=String(state.coins);
    coin(g,gap+6*k,y,k);
    label(g,value,gap+(17+3*value.length)*k,y,k);
    if(Number.isInteger(state.gate)){
      const u=Math.max(1,round(k*.72));
      for(const [j,n] of (state.thresholds??[]).entries()){
        const left=gap+16*j*u,top=y+9*k;
        g.fillStyle=ink;g.fillRect(left,top,15*u,12*u);
        const tint=j<state.gate?yellow:j===state.gate?teal:'#aaaaaa';
        label(g,String(n),left+7*u,top+5*u,u,tint,null);
        g.fillStyle=j<state.gate?yellow:'#555555';g.fillRect(left+u,top+10*u,13*u,u);
      }
    }
  }
  const x=w-gap;
  if(state.place>0&&state.entries>=state.place){
    const rank=state.place+'/'+state.entries;
    label(g,rank,x-3*k*rank.length,y,k);
  }
  if(state.item==='Banana Split')banana(g,x-k*8,y+(state.place?18*k:0),k);
}
export function createRaceOpening(root){
  const sheet=document.createElement('canvas');
  sheet.className='race-opening';sheet.setAttribute('role','img');
  const g=sheet.getContext('2d');
  const logo=root.querySelector('.title-logo')??new Image();
  if(!logo.getAttribute('src'))logo.src='/plate/plate-logo.png';
  let last;
  function draw(state,basis,still=false){
    const cue=state&&raceCue(state);
    if(!state){hide();return;}
    if(!sheet.parentNode)root.append(sheet);
    const signature=state.phase+'/'+cue;
    if(last!==signature){
      last=signature;root.dataset.racePhase=state.phase;root.dataset.raceCue=cue;
      sheet.setAttribute('aria-label',state.phase==='lobby'?cue:['Rat Race','Level 1',cue].filter(Boolean).join(' · '));
    }
    const ratio=Math.min(2,globalThis.devicePixelRatio||1,2048/Math.max(1,sheet.clientWidth,sheet.clientHeight));
    const w=round(sheet.clientWidth*ratio),h=round(sheet.clientHeight*ratio);
    if(!w||!h||!g)return;
    if(sheet.width!==w||sheet.height!==h){sheet.width=w;sheet.height=h;}
    else g.clearRect(0,0,w,h);
    if(state.phase==='running'||state.phase==='finished'){
      gateNumber(g,w,h,state,basis);
      // Keep the nearest distinct impacts readable even during a mass start.
      const impacts=[];
      for(const item of state.items??[]){
        const p=project(basis,item.at,w,h);
        if(p && p[0]>=0 && p[0]<=w && p[1]>=0 && p[1]<=h && item.age>=0 && item.age<hz*.55 && item.hits?.length)
          impacts.push({p,item});
      }
      impacts.sort((a,b)=>a.p[2]-b.p[2]);
      const visible=[];
      for(const hit of impacts){
        if(visible.some(v=>Math.hypot(hit.p[0]-v.p[0],hit.p[1]-v.p[1])<Math.min(w,h)*.16))continue;
        visible.push(hit);
        if(visible.length===3)break;
      }
      for(let i=visible.length-1;i>=0;i--)shunt(g,w,h,basis,visible[i].item,still,i===0);
      score(g,w,h,state);
    }
    if(cue)opening(g,w,h,cue,state,logo,still);
  }
  function hide(){
    sheet.remove();last=null;
    delete root.dataset.racePhase;delete root.dataset.raceCue;
  }
  return {draw,hide};
}
