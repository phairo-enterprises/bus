import {drawGravyAvatar} from './gravy-avatar.js';

const basis={right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:-1}};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const initialPose=()=>({x:.85,y:.78,yaw:0,pitch:0});

function drawCompanionStage(context,image,pose){
  const {width,height}=context.canvas;
  context.fillStyle='#121119';context.fillRect(0,0,width,height);
  const w=image?.videoWidth||image?.width,h=image?.videoHeight||image?.height;
  if(w&&h){
    const scale=Math.min(width/w,height/h);
    context.drawImage(image,(width-w*scale)/2,(height-h*scale)/2,w*scale,h*scale);
  }
  const radius=height*.115;
  drawGravyAvatar(context,clamp(pose.x*width,radius,width-radius),clamp(pose.y*height,radius,height-radius),
    radius,basis,{x:0,y:0,z:0,yaw:pose.yaw,pitch:pose.pitch,roll:0});
}

export function createCompanionPanel(feeds,browser=globalThis){
  const doc=browser.document,root=doc.createElement('section'),canvas=doc.createElement('canvas');
  canvas.width=1280;canvas.height=720;canvas.tabIndex=0;
  canvas.style.cssText='display:block;width:100%;height:auto;max-height:65vh;object-fit:contain;touch-action:none';
  canvas.setAttribute('aria-label','Stream stage. Drag the avatar to place it. Move the pointer to aim. Arrow keys reposition the avatar. Shift and arrows aim.');
  const context=canvas.getContext('2d',{alpha:false});
  const status=doc.createElement('p');status.setAttribute('role','status');
  const instructions=doc.createElement('p');instructions.textContent='Drag Gravy Guy to place the avatar. Move the pointer to aim. Arrow keys move the avatar. Shift and arrows aim.';
  const pose=initialPose();
  let drag=null,revision=0,painted=null,previousSource,available=false;
  function action(label,fn){
    const button=doc.createElement('button');button.type='button';button.textContent=label;
    button.onclick=async()=>{
      button.disabled=true;
      try{await fn();}
      catch(error){status.textContent=error.name==='NotAllowedError'?'Window selection cancelled.':error.message;}
      finally{button.disabled=false;}
    };
    root.append(button);
  }
  root.append(canvas,status,instructions);
  if(browser.navigator.mediaDevices?.getDisplayMedia)action('Choose native game window',async()=>{
    const stream=browser.navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
    await feeds.attach('',stream);
  });
  if(canvas.requestFullscreen)action('Fullscreen stage',async()=>{await canvas.requestFullscreen();canvas.focus();});
  action('Center avatar',()=>{Object.assign(pose,{x:.5,y:.5,yaw:0,pitch:0});revision++;});
  function pointer(event){
    const rect=canvas.getBoundingClientRect(),scale=Math.min(rect.width/canvas.width,rect.height/canvas.height);
    const width=canvas.width*scale,height=canvas.height*scale;
    if(!width||!height)return null;
    return {x:clamp((event.clientX-rect.left-(rect.width-width)/2)/width,0,1),
      y:clamp((event.clientY-rect.top-(rect.height-height)/2)/height,0,1)};
  }
  canvas.addEventListener('pointerdown',event=>{
    const at=pointer(event);if(!at || event.button!==0 || drag!==null)return;
    canvas.focus();event.preventDefault();
    if(Math.hypot((at.x-pose.x)*canvas.width,(at.y-pose.y)*canvas.height)<=canvas.height*.13){
      drag={id:event.pointerId,dx:pose.x-at.x,dy:pose.y-at.y};canvas.setPointerCapture(event.pointerId);
    }else{aim(at);}
  });
  function aim(at){
    pose.yaw=clamp((at.x-pose.x)*4,-1.5,1.5);
    pose.pitch=clamp((pose.y-at.y)*3,-1.15,1.15);revision++;
  }
  function place(x,y){
    const margin=.115*canvas.height/canvas.width;
    pose.x=clamp(x,margin,1-margin);pose.y=clamp(y,.115,.885);revision++;
  }
  canvas.addEventListener('pointermove',event=>{
    if(!drag){const at=pointer(event);if(at)aim(at);return;}
    if(drag.id===event.pointerId){const at=pointer(event);if(at)place(at.x+drag.dx,at.y+drag.dy);}
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
    if(drag?.id===e.pointerId)drag=null;
  });
  canvas.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!delta)return;
    e.preventDefault();e.stopPropagation();
    if(e.shiftKey){pose.yaw=clamp(pose.yaw+delta[0]*.16,-1.5,1.5);pose.pitch=clamp(pose.pitch-delta[1]*.16,-1.15,1.15);revision++;}
    else place(pose.x+delta[0]*.025,pose.y+delta[1]*.025);
  });
  function draw(){
    if(!root.isConnected || !root.closest('dialog[open]'))return;
    const source=feeds.liveCapture('');
    const image=source!=null?feeds.drawable('')?.image:null;
    if(source!==previousSource || available!==Boolean(image)){
      previousSource=source;available=Boolean(image);
      status.textContent=source==null?'Choose a native game window to add the shared feed.':image?'Shared game window active.':'Waiting for the shared window.';
    }
    const key=revision+'/'+(source==null?'idle':feeds.revision(''));
    if(context && painted!==key){drawCompanionStage(context,image,pose);painted=key;}
    browser.requestAnimationFrame(draw);
  }
  browser.requestAnimationFrame(draw);return root;
}
