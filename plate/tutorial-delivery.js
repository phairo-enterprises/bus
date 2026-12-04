import {locusText} from './locus-canvas.js';
import {deliveryHouse,deliveryDropOffset} from './delivery-layout.js';
import {openFoodDelivery,receiveFoodDelivery} from './dire-custody.js';
import {createTraversal} from './vector-traversal.js';

// Coordinates come from the editor's delivery fixture. This practice record
// lives only in its lesson; it never writes into the participant's delivery log.
const stops = [
  {name:'Front door',x:120,z:2,y:1},
  {name:'Side doorway',x:238,z:100,y:1},
  {name:'Beside the porch bench',...deliveryDropOffset}
];
const street = {x:120,y:0,z:-32};
const drop = stops[2];
function paint(canvas,stop,route) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w=392,h=246;
  const dpr=Math.min(2,window.devicePixelRatio || 1);
  canvas.width=w*dpr; canvas.height=h*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#15242b'; ctx.fillRect(0,0,w,h);
  ctx.translate(35,48);
  for(const part of deliveryHouse.parts) {
    ctx.fillStyle='#'+part.color.toString(16).padStart(6,'0');
    ctx.fillRect(part.x,part.z,part.size[0],part.size[2]);
  }
  if(route) {
    ctx.beginPath(); ctx.strokeStyle='#f0d8a1'; ctx.lineWidth=2; ctx.setLineDash([4,4]);
    route.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.z):ctx.moveTo(p.x,p.z));
    ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.strokeStyle='#65e3bb'; ctx.lineWidth=2;
  ctx.strokeRect(drop.x-10,drop.z-10,20,20);
  stops.forEach((p,i)=>{
    ctx.fillStyle='#0f1c22';ctx.strokeStyle=p===stop?'#ffd184':'#b7d1d0';
    ctx.lineWidth=p===stop?3:1;ctx.beginPath();ctx.arc(p.x,p.z,7,0,2*Math.PI);ctx.fill();ctx.stroke();
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 10px sans-serif';locusText.fill(ctx,String(i+1),p.x,p.z+3.5);
  });
  ctx.textAlign='left';ctx.fillStyle='#c2d1d3';ctx.font='12px sans-serif';locusText.fill(ctx,'Street',6,-19);
  locusText.fill(ctx,'House',15,83);locusText.fill(ctx,'Porch',252,157);
}
export function mountDeliveryLesson(host) {
  const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const root=el('section');root.className='delivery-lesson';
  const title=el('h3','Side-porch delivery');
  const canvas=el('canvas');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','Floor plan with a street entrance, side doorway, and a marked drop point beside the porch bench.');
  const choice=el('select');stops.forEach((p,i)=>choice.add(new Option((i+1)+'. '+p.name,String(i))));
  const label=el('label','Arrival point');label.append(choice);
  const readout=el('p');readout.setAttribute('role','status');
  const details=el('p');
  const actions=el('div');actions.className='lesson-actions';
  const act=(name,run)=>{const b=el('button',name);b.type='button';b.onclick=run;actions.append(b);return b;};
  let order=null, route=null, here=null;
  const pickup=act('Pick up meal',()=>{
    order=openFoodDelivery({id:'practice-porch',food:'Fruit bowl',sender:'Kitchen',recipient:'Porch recipient',carrier:'Carrier',pickedUpAt:0});
    draw('The carrier received the fruit bowl.');
  });
  const arrive=act('Walk to point',()=>{
    const target=stops[choice.selectedIndex];
    // Generate an approach from the street, following the outside of the house.
    const path=[street];
    if(target!==stops[0])path.push({x:drop.x,y:0,z:street.z},{x:drop.x,y:1,z:72});
    if(target===stops[1])path.push({x:drop.x,y:1,z:target.z});
    path.push({x:target.x,y:target.y,z:target.z});
    route=createTraversal({space:'simulated',mover:'Carrier',mode:'walk',frame:'practice-house',unit:'editor unit',points:path});
    here=target;
    draw(target===drop?'At the exact drop point. The carrier still holds the bowl.':'Reached '+target.name.toLowerCase()+'. The requested drop point is beside the bench.');
  });
  const receive=act('Confirm intact handoff',()=>{
    if(here!==drop || order?.status!=='in-transit')return;
    order=receiveFoodDelivery(order,{restaurantId:'Porch recipient',carrier:'Carrier',food:'Fruit bowl',intact:true,receivedAt:1});
    draw('The recipient confirmed the intact fruit bowl. The handoff now has a receipt.');
  });
  act('Reset exercise',()=>{order=route=here=null;choice.selectedIndex=0;draw('Practice reset.');});
  function draw(message){
    pickup.disabled=Boolean(order);
    arrive.disabled=order?.status!=='in-transit';
    receive.disabled=here!==drop || order?.status!=='in-transit';
    details.textContent=order?'Holder: '+order.holder+' · '+order.status+
      (here?' · At '+here.name+' ('+[here.x,here.y,here.z].join(', ')+')':''):
      'Order: one fruit bowl, beside the side-porch bench.';
    readout.textContent=message;paint(canvas,stops[choice.selectedIndex],route);
  }
  choice.onchange=()=>{paint(canvas,stops[choice.selectedIndex],route);};
  root.append(title,canvas,details,label,actions,readout);host.append(root);draw('Awaiting pickup at the kitchen.');
}
