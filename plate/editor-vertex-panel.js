// Shared, display-only drawing. The panel owns pointer input; keyboard previews do not.
export function drawVertexGrid(canvas,draft){
  if(!canvas?.getContext)return;
  canvas.width=360;canvas.height=220;
  let c;
  try{c=canvas.getContext('2d');}catch{return;}
  if(!c?.fillRect||!c.beginPath)return;
  const axes=draft.plane.split(',').map(Number),value=Number(draft.grid);
  const step=Number.isInteger(value)&&value>=1&&value<=4096?value:16;
  c.fillStyle='#172531';c.fillRect(0,0,360,220);c.lineWidth=1;
  for(let tick=-12;tick<=12;tick++){
    c.strokeStyle=tick?'#314956':'#66818d';c.beginPath();
    c.moveTo(180+tick*16,0);c.lineTo(180+tick*16,220);c.moveTo(0,110+tick*16);c.lineTo(360,110+tick*16);c.stroke();
  }
  const at=v=>[180+16*v[axes[0]]/step,110-16*v[axes[1]]/step];
  const selected=draft.faces[draft.selectedFace];
  function triangle(face){
    c.beginPath();face.forEach((i,j)=>{const p=at(draft.vertices[i]);if(j)c.lineTo(...p);else c.moveTo(...p);});
    c.closePath();c.fill();c.stroke();
  }
  c.strokeStyle='#78c5b8';c.fillStyle='rgba(92,192,177,.18)';
  for(const face of draft.faces)if(face!==selected)triangle(face);
  if(selected){
    c.strokeStyle='#ffb964';c.fillStyle='rgba(255,185,100,.4)';c.lineWidth=2;
    triangle(selected);c.lineWidth=1;
  }
  if(draft.strip.length>1){
    c.strokeStyle='#ffd990';c.beginPath();
    c.moveTo(...at(draft.vertices[draft.strip.at(-2)]));
    c.lineTo(...at(draft.vertices[draft.strip.at(-1)]));c.stroke();
  }
  for(const [i,v] of draft.vertices.entries()){
    const [x,y]=at(v);c.fillStyle=i===draft.selected?'#ffd990':'#c7e8ea';c.fillRect(x-2,y-2,5,5);
  }
}

export function createVertexPanel(workshop,{section,el,field,input,options,button,belt,pose,selected,apply,color}){
  const s=section('Vertex construction');
  const title=field(s,'Mesh name',input('text','Vertex strip'));title.maxLength=64;
  const plane=field(s,'Drawing plane',el('select'));
  options(plane,[['0,2','X / Z · plan'],['0,1','X / height · front'],['2,1','Z / height · side']]);
  const grid=field(s,'Grid spacing',input('number','16'));grid.min=1;grid.max=4096;
  const canvas=el('canvas');canvas.width=360;canvas.height=220;
  canvas.style.cssText='width:100%;height:auto;max-width:420px;display:block;touch-action:manipulation;cursor:crosshair';
  canvas.setAttribute('aria-label','Click the grid to add a strip vertex. The numeric controls also place exact coordinates.');
  s.append(canvas);
  const directions=['Local X','Local height','Local Z'],coordinates=directions.map(k=>field(s,k,input('number','0')));
  const vertices=field(s,'Draft vertex',el('select')),description=el('p');s.append(description);
  const drafts=new Map();
  function draft(){
    const id=workshop.document.id;
    if(!drafts.has(id))drafts.set(id,{vertices:[],faces:[],strip:[]});
    return drafts.get(id);
  }
  function draw(){
    const d=draft(),axes=plane.value.split(',').map(Number),c=canvas.getContext('2d');
    const value=Number(grid.value),step=Number.isInteger(value)&&value>0?value:16;
    c.fillStyle='#172531';c.fillRect(0,0,360,220);c.lineWidth=1;
    const pixel=(v,i)=>i?110-16*v/step:180+16*v/step;
    for(let tick=-12;tick<=12;tick++){
      c.strokeStyle=tick?'#314956':'#66818d';c.beginPath();
      c.moveTo(180+tick*16,0);c.lineTo(180+tick*16,220);c.moveTo(0,110+tick*16);c.lineTo(360,110+tick*16);c.stroke();
    }
    const at=v=>[pixel(v[axes[0]],0),pixel(v[axes[1]],1)];
    c.strokeStyle='#78c5b8';c.fillStyle='rgba(92,192,177,.18)';
    for(const face of d.faces){
      c.beginPath();face.forEach((i,j)=>{const p=at(d.vertices[i]);if(j)c.lineTo(...p);else c.moveTo(...p);});
      c.closePath();c.fill();c.stroke();
    }
    for(const [i,v] of d.vertices.entries()){
      const [x,y]=at(v);c.fillStyle=i===Number(vertices.value)?'#ffd990':'#c7e8ea';c.fillRect(x-2,y-2,5,5);
    }
    description.textContent=d.vertices.length+' vertices · '+d.faces.length+' triangles · '+d.strip.length+' vertices in the current strip';
  }
  function refresh(index){
    const d=draft();
    options(vertices,d.vertices.map((v,i)=>[String(i),(i+1)+' · '+v.join(', ')]),String(index??vertices.value));
    draw();
  }
  function values(){
    const point=coordinates.map(n=>n.valueAsNumber);
    if(!point.every(n=>Number.isInteger(n)&&Math.abs(n)<=65536))throw Error('Enter integer local coordinates from −65536 to 65536.');
    return point;
  }
  function append(){
    const d=draft(),point=values(),prev=d.vertices.length;
    const old=d.vertices.findIndex(v=>v.every((n,i)=>n===point[i])),index=old>=0?old:prev;
    if(index===prev&&prev>=512)throw Error('This mesh has reached 512 vertices.');
    if(d.strip.length>=2){
      if(d.faces.length>=512)throw Error('This mesh has reached 512 faces.');
      const [i,j]=d.strip.slice(-2),a=d.vertices[i],b=d.vertices[j],u=b.map((n,k)=>n-a[k]),v=point.map((n,k)=>n-a[k]);
      if(u[1]*v[2]===u[2]*v[1]&&u[2]*v[0]===u[0]*v[2]&&u[0]*v[1]===u[1]*v[0])throw Error('The next point must form a triangle. Start another strip to cross a gap.');
      d.faces.push(d.strip.length%2?[j,i,index]:[i,j,index]);
    }
    if(d.strip.at(-1)===index)throw Error('Choose a different point.');
    if(index===prev)d.vertices.push(point);
    d.strip.push(index);refresh(index);
  }
  const edit=belt(s),add=button(edit,'Add vertex',append);
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect(),axes=plane.value.split(',').map(Number),step=grid.valueAsNumber;
    if(!(Number.isInteger(step)&&step>=1&&step<=4096)){grid.reportValidity();return;}
    coordinates[axes[0]].value=Math.round(((e.clientX-r.left)*360/r.width-180)/16)*step;
    coordinates[axes[1]].value=Math.round((110-(e.clientY-r.top)*220/r.height)/16)*step;
    add.click();
  };
  plane.onchange=draw;grid.oninput=draw;
  vertices.onchange=()=>{const v=draft().vertices[Number(vertices.value)];if(v)v.forEach((n,i)=>coordinates[i].value=n);draw();};
  button(edit,'Move draft vertex',()=>{if(!vertices.value)throw Error('Select a draft vertex.');
    draft().vertices[Number(vertices.value)]=values();refresh();});
  button(edit,'Start another strip',()=>{if(draft().strip.length>0&&draft().strip.length<3)throw Error('Finish the current triangle first.');
    draft().strip=[];draw();});
  button(edit,'Clear draft',()=>{drafts.delete(workshop.document.id);refresh();});
  function source(){const {vertices,faces,strip}=draft();if(strip.length===1||strip.length===2)throw Error('Finish the current triangle first.');return {vertices,faces};}
  function load(key){
    const ids=selected(),doc=workshop.document,p=doc.placements.find(p=>p.id===ids[0]),item=doc.items.find(i=>i.id===p?.item);
    const data=item?.parts.length===1&&item.parts[0][key];
    if(ids.length!==1||!data)throw Error('Select one placement with the requested mesh.');
    drafts.set(doc.id,{...structuredClone(data),strip:[]});title.value=item.name;refresh(0);vertices.onchange();
  }
  button(edit,'Load selected base',()=>load('mesh'));
  button(edit,'Load selected detail',()=>load('detail'));
  button(edit,'Place physical mesh',()=>apply(()=>workshop.placeMesh(title.value.trim(),source(),pose(),color()),'Physical mesh placed.'));
  button(edit,'Update selected base',()=>apply(()=>workshop.replaceMesh(selected(),source()),'Physical mesh updated.'),selected);
  button(edit,'Attach ReShade detail',()=>apply(()=>workshop.attachDetail(selected(),source()),'Aligned render detail attached. The base supplies collision.'),selected);
  return refresh;
}
