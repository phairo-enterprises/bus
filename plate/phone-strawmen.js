// Two local indicators on the existing lower display. They have no scene IDs,
// collision, camera, input, or authority. The normal CMC alone moves Gravy Guy.
export const phonePanelTitle='Bottom panels · Motion strawmen';
export function showPhonePanel(ctx,back=ctx.back){
  const id='phone-strawmen',phone=ctx.phoneVisit?.phone;
  function page(){
    const enabled=phone?.shown,period=phone?.interval,live=phone?.active && period;
    const controls=[];
    if(live){
      controls.push({id:'phone-show',label:enabled?'Hide strawmen':'Show strawmen',pressed:enabled,
        run:()=>phone.compare(!enabled,period)});
      for(const ms of [200,500,1000])controls.push({id:'phone-sync-'+ms,label:'Sync '+ms/1000+' s',
        pressed:ms===period,run:()=>phone.compare(enabled,ms)});
    }
    controls.push({id:'phone-done',label:'Return to world',run:ctx.returnTo3D});
    const info=!period?'Requires MAX for Android with Google Activity Recognition support.':
      !live?'Enter local World’s Fastest to compare activity.':
      phone.status!=='recording'?phone.description:
      ctx.pinsAvailable?.()===false?'Enable the lower display in Loadout.':
      (enabled?'On':'Off')+' · '+period/1000+' s · Google score /100 · Steps unscored';
    const status=phone?.status;
    const release=phone?.watch(()=>{
      if(ctx.isPage(id) && (phone.shown!==enabled || phone.interval!==period || status!==phone.status))page();
    });
    ctx.show({id,title:phonePanelTitle,description:info,items:controls,back,onClose:release});
  }
  page();
}

const modes={unknown:'Unknown',unavailable:'Unavailable',walk:'Walk',run:'Run',still:'Still',other:'Other'};
function delay(row){
  if(row?.delay==null)return 'No sample';
  const ms=row.delay;
  return (ms>=1500?'Late ':row.late?'Last delay ':'Delay ')+(ms>=10000?Math.floor(ms/1000)+' s':ms+' ms');
}
function figure(c,x,y,r,mode,time,reduced,color){
  const run=mode==='run',moving=run||mode==='walk';
  const phase=reduced?1:Math.sin(time*(run ? .014 : .008));
  const stride=moving?(run?6:4)*phase:0;
  const lean=run?2:0;
  c.save();c.translate(x,y);c.scale(r/16,r/16);
  c.strokeStyle=color;c.lineCap='round';c.lineJoin='round';
  c.lineWidth=1;c.globalAlpha=.4;c.beginPath();c.arc(0,0,15,0,Math.PI*2);c.stroke();
  c.globalAlpha=1;c.lineWidth=2;
  const line=(...p)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.stroke();};
  c.fillStyle=color;c.beginPath();c.arc(lean,-8,2.6,0,Math.PI*2);c.fill();
  line(lean,-4,0,3);
  for(const side of [-1,1]){
    const f=stride*side;
    line(lean,-3,side*3+lean-f*.55,0,side*4-f,run?-2:3);
    line(0,3,side*2+f*.7+(run?1:0),7-Math.max(0,f)*.5,side*3+f,11-Math.abs(f)*.45);
  }
  c.restore();
}

export function createPhoneDock(dock){
  let pane,signature,last=-Infinity;
  function hide(){
    if(!pane)return;
    pane.remove();pane=null;signature=null;last=-Infinity;
  }
  function draw(phone,time,reduced){
    if(!phone?.active || !phone.shown || phone.status!=='recording'){hide();return;}
    if(!pane){
      pane=dock.ownerDocument.createElement('canvas');
      pane.id='phone-strawmen';pane.setAttribute('role','img');
    }
    if(!pane.parentElement)dock.append(pane);
    const data=phone.sources??{},a=data.steps,b=data.google;
    const name=x=>modes[x?.mode]??modes.unknown;
    const state=data.basis==='conflict'?'Conflict':name(data);
    const score=b?.confidence==null?'—':b.confidence+'/100';
    const label='Steps · '+name(a)+' · '+delay(a)+' · Unscored / Google · '+name(b)+' · '+delay(b)+
      ' · '+(b?.late?'Last confidence ':'Confidence ')+score+' / Gravy Guy · '+state+' / Sync '+phone.interval+' ms';
    const w=pane.clientWidth,h=pane.clientHeight;
    if(!w || !h)return;
    const key=[label,w,h,reduced].join('|');
    const moving=[a,b].some(r=>['walk','run'].includes(r?.mode));
    if(signature===key && (reduced || !moving || time-last<50))return;
    if(signature!==key)pane.setAttribute('aria-label',label);
    signature=key;last=time;
    const ratio=Math.min(2,globalThis.devicePixelRatio||1);
    if(pane.width!==Math.round(w*ratio))pane.width=Math.round(w*ratio);
    if(pane.height!==Math.round(h*ratio))pane.height=Math.round(h*ratio);
    const c=pane.getContext('2d');
    if(!c)return;
    c.setTransform(ratio,0,0,ratio,0,0);
    c.fillStyle='#071728';c.fillRect(0,0,w,h);
    const gap=Math.min(12,w*.024),col=w*.37,mid=w-2*col;
    const size=Math.max(8,Math.min(13,h/4.9,w/31)),radius=Math.min(23,h*.30,col*.14);
    const text=(value,x,y,width,color,n,align='left')=>{
      c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;
      c.font='600 '+n+'px system-ui,sans-serif';c.fillText(value,x,y,width);
    };
    for(const [offset,title,row,color] of [[0,'STEP ESTIMATE',a,'#52eed3'],[col+mid,'GOOGLE · '+score,b,'#ffcf78']]){
      c.fillStyle=color;c.fillRect(offset,0,col,2);
      const x=offset+gap+2*radius+gap*.7,space=col-(x-offset)-gap*.55;
      figure(c,offset+gap+radius,h/2,radius,row?.mode,time,reduced,color);
      text(title,x,h*.23,space,color,size*.82);
      text(name(row),x,h*.51,space,'#f6fbff',size*1.23);
      text(delay(row),x,h*.79,space,'#c4d6e6',size*.88);
    }
    c.fillStyle='#153247';c.fillRect(col,0,mid,h);
    text('GRAVY GUY',w/2,h*.23,mid-gap,'#b6e4ff',size*.78,'center');
    text(state,w/2,h*.51,mid-gap,data.basis==='conflict'?'#ffab91':'#ffffff',size*1.23,'center');
    const from={both:'Both',steps:'Steps',google:'Google'}[data.basis]??'Sync';
    text(from+' · '+phone.interval/1000+' s',w/2,h*.79,mid-gap,'#c4d6e6',size*.88,'center');
  }
  return {draw,hide};
}
