import {locusText} from './locus-canvas.js';
// Interactive design exhibits. This module only draws diagrams in the lesson
// panel; it never mutates a player, camera, collision shape or movement plan.
function el(tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}
function slider(label,min,max,step,value,update){
  const wrap=el('label',label),input=el('input');
  Object.assign(input,{type:'range',min,max,step,value});
  input.setAttribute('aria-label',label);
  input.addEventListener('input',update);
  wrap.append(input);return {wrap,input};
}
function button(label,run){
  const node=el('button',label);node.type='button';node.addEventListener('click',run);return node;
}
const ink={mint:'#80eacd',white:'#e9f3f5',amber:'#ffc886',gray:'#7c949e',blue:'#9ebeff',floor:'#4e656f'};
function line(c,x,y,ex,ey,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.stroke();
}
function arrow(c,x,y,ex,ey,color){
  line(c,x,y,ex,ey,color,2);
  const angle=Math.atan2(ey-y,ex-x);
  for(const sign of [-1,1])line(c,ex,ey,ex-7*Math.cos(angle+sign*.45),ey-7*Math.sin(angle+sign*.45),color,2);
}
function circle(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function text(c,label,x,y,color=ink.white){
  c.font='12px monospace';c.fillStyle=color;locusText.fill(c,label,x,y);
}
function prepare(canvas,description){
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',description);
  const c=canvas.getContext('2d');
  if(c){c.setTransform(2,0,0,2,0,0);c.fillStyle='#101d28';c.fillRect(0,0,340,146);}
  return c;
}

function tiltStudy(section,canvas){
  const control=slider('Body tilt',-75,75,15,15,render),out=el('output');
  function render(){
    const tilt=control.input.valueAsNumber,rad=tilt*Math.PI/180;
    const desc='Body tilt '+tilt+'°. Camera level. Contact normal vertical.';
    out.value=desc;
    const c=prepare(canvas,desc);if(!c)return;
    line(c,12,120,328,120,ink.floor,3);
    // The camera and the reference normal stay in world coordinates.
    c.strokeStyle=ink.blue;c.lineWidth=1.8;c.strokeRect(14,31,17,11);
    line(c,31,35,39,31,ink.blue);line(c,39,31,39,42,ink.blue);line(c,39,42,31,38,ink.blue);
    c.setLineDash([4,4]);line(c,45,37,321,37,ink.blue);c.setLineDash([]);
    text(c,'Camera level',14,23,ink.blue);
    arrow(c,78,118,78,62,ink.amber);text(c,'Contact normal',18,138,ink.amber);
    const x=211,y=92,r=27;
    circle(c,x,y,r,'#346b65');c.setLineDash([3,3]);line(c,x,120,x,48,ink.gray);c.setLineDash([]);
    const dx=Math.sin(rad),dy=-Math.cos(rad);
    line(c,x-dx*r,y-dy*r,x+dx*r,y+dy*r,ink.mint,3);
    arrow(c,x,y,x+dx*39,y+dy*39,ink.mint);circle(c,x+dx*21,y+dy*21,3.5,ink.white);
    circle(c,x,119,2.6,ink.amber);text(c,'Marked body',218,138,ink.mint);
  }
  section.append(el('p','Change the marked body’s tilt. The camera horizon, floor and contact normal stay fixed. The 15° starting pose comes from the architect’s planar example.'),control.wrap,canvas,out);render();
}

function wallStudy(section,canvas){
  let phase='approach',release=0;
  const speed=slider('Incoming speed · normalized',0,100,1,60,reset);
  const time=slider('Elapsed after contact · normalized',0,100,1,0,()=>{phase='contact';render();});
  const out=el('output'),tools=el('div');
  const contact=button('Make contact',()=>{phase='contact';time.input.value=0;render();});
  const jump=button('Release jump',()=>{release=remaining();phase='released';render();});
  const expire=button('Let timer expire',()=>{phase='contact';time.input.value=speed.input.value;render();});
  tools.append(contact,jump,expire);
  function reset(){phase='approach';release=0;time.input.value=0;render();}
  function remaining(){return Math.max(0,speed.input.valueAsNumber-time.input.valueAsNumber);}
  function render(){
    const strength=speed.input.valueAsNumber,elapsed=time.input.valueAsNumber;
    const left=remaining(),held=phase==='contact'&&left>0;
    time.input.disabled=phase==='approach'||phase==='released';
    jump.disabled=!held;expire.disabled=!held;
    const title=phase==='approach'?'Approach':phase==='released'?'Released':held?'Held':'Expired';
    let desc=title+' · incoming '+strength+'/100';
    if(phase==='released')desc+=' · remaining timer spent on jump '+release+'/100';
    else if(phase==='contact')desc+=' · elapsed '+elapsed+'/100 · remaining timer '+left+'/100';
    out.value=desc;
    const c=prepare(canvas,desc+'. Compare collision only on the left and scripted adhesion on the right.');if(!c)return;
    for(const [i,label] of ['Collision only','Scripted adhesion'].entries()){
      const x=9+i*169,wall=x+144;
      text(c,label,x,18);
      c.fillStyle=ink.floor;c.fillRect(wall,30,6,103);
      c.setLineDash([3,4]);line(c,wall-24,30,wall-24,133,ink.gray);c.setLineDash([]);
      const approaching=phase==='approach';
      const released=i===1&&phase==='released';
      const bx=approaching?wall-56:released?wall-48:wall-10;
      const by=approaching?78:released?74-release*.38:i===1&&held?74:Math.min(124,74+(i===0?elapsed:Math.max(0,elapsed-strength))*.8);
      circle(c,bx,by,9,i===0?ink.gray:ink.mint);
      if(approaching){
        if(strength)arrow(c,bx+11,by,Math.min(wall-3,bx+18+strength*.25),by,ink.amber);
        text(c,'Approach',x,141,ink.amber);
      } else if(i===1&&held){
        arrow(c,bx-31,by,bx+6,by,ink.mint);arrow(c,bx-1,by-10,bx-1,by-34,ink.blue);
        text(c,'Inward + counter-gravity',x,141,ink.mint);
      } else if(released){
        arrow(c,bx-5,by-6,bx-13-release*.45,by-12-release*.2,ink.amber);
        text(c,'Jump from reserve',x,141,ink.amber);
      } else {
        arrow(c,bx-1,by-2,bx-1,Math.min(135,by+20),ink.blue);
        text(c,i===0?'Surface blocks entry':'Timer empty',x,141,ink.blue);
      }
    }
  }
  section.append(el('p','The dashed band senses proximity. Contact with the solid wall starts the study. This diagram maps incoming speed to an equal unitless timer. Scrub elapsed time, then spend the remaining timer on a jump or let it expire.'),
    speed.wrap,time.wrap,tools,canvas,out);render();
}

export function mountContactStudy(container,lessonId){
  if(!['move-wall','move-tilt'].includes(lessonId))return ()=>{};
  const section=el('section'),canvas=el('canvas');
  section.className='contact-study';section.setAttribute('aria-label','Contact design study');
  section.append(el('h3',lessonId==='move-wall'?'Wall attachment study':'Body orientation study'));
  canvas.width=680;canvas.height=292;
  Object.assign(canvas.style,{position:'static',display:'block',width:'100%',height:'auto',pointerEvents:'none'});
  if(lessonId==='move-wall')wallStudy(section,canvas);else tiltStudy(section,canvas);
  container.append(section);return ()=>section.remove();
}
