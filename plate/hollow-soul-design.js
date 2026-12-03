import {hollowSoulLocations,hollowSoulLinks} from './hollow-soul-atlas.js';
import {buildDesignLayout,stepDesignAvatar} from './hollow-soul-design-layout.js';
export {projectDesignFloor} from './hollow-soul-design-layout.js';

const source='Hollow Soul world design candidate, revision 6';
const saveKey='max.hollow-soul.design-exploration.v1';
const entrance='design:A0:0';
const rooms=new Map(),locations=new Map(),layouts=new Map();
const vectors={north:[0,1],south:[0,-1],west:[-1,0],east:[1,0]};
for(const site of hollowSoulLocations){
  const local=site.spaces.map(([name,style],i)=>{
    const room={id:'design:'+site.id+':'+i,location:site.name,context:site.context,name,style,doors:[]};
    rooms.set(room.id,room);
    return room;
  });
  locations.set(site.id,local);
}
function connect(a,b,forward=true,back=true){
  a.doors.push({destination:b.id,label:b.location===a.location?b.name:b.location+' · '+b.name,exit:forward});
  b.doors.push({destination:a.id,label:a.location===b.location?a.name:a.location+' · '+a.name,exit:back});
}
for(const spaces of locations.values()){
  for(let i=1;i<spaces.length;i++)connect(spaces[i-1],spaces[i]);
}
// Choose a named space at each end of the register's physical macro links.
// Their specific door placements are authored here. The survey can traverse
// story gates on the design copy, while one-way physical exits retain direction.
const endpoints={
  'A0:A1':[2,0],'A1:A2':[0,1],'A1:A3':[0,0],'B0:B1':[0,0],'B1:B2':[2,2],'B1:B3':[1,0],
  'A2:W0':[2,0],'B2:W0':[1,0],'D1:W0':[0,2],'R1:W0':[0,0],'PORT_C0:R1':[0,1],
  'PORT_C0:W1':[0,0],'W1:W2':[2,0],'PORT_C1:W1':[0,2],'E0:W2':[0,1],'E0:EA':[2,0],
  'E0:EB':[2,0],'E0:E1':[2,0],'E1:E2':[3,0],'E0:E2':[0,2],'PORT_C0:R2':[0,0],
  'R2:W3':[1,0],'D2:W3':[0,1],'R3:W3':[0,0],'PORT_C2:R3':[0,1],'PORT_C2:W4':[0,1],
  'D3:W4':[0,0],'W4:W5':[0,0],'D4:W5':[0,2],'D4:D5':[2,0],'D5:W5':[2,2],
  'R4:W5':[1,0],'PORT_C2:R4':[0,0],'K1:PORT_C0':[0,0],'K1:PORT_C1':[2,0],
  'K2:PORT_C1':[0,0],'K2:PORT_C2':[2,0],'K3:PORT_C0':[0,0],'K3:PORT_C2':[3,0],
  'C0:O1':[1,0],'C1:O2':[3,0],'C0:PORT_C0':[0,0],'C1:PORT_C1':[0,0],'C2:PORT_C2':[0,0]
};
for(const [a,b] of hollowSoulLinks){
  const link=a+':'+b,[from,to]=endpoints[link];
  connect(locations.get(a)[from],locations.get(b)[to],link!=='E0:E2',link!=='E1:E2');
}
export function designMapRoom(id){
  const room=rooms.get(id);
  if(!room)return null;
  if(!layouts.has(id))layouts.set(id,buildDesignLayout(room));
  return layouts.get(id);
}

// The only persistent state here is a position in the design copy. The guest
// adapter owns campaign progress and is never contacted by this module.
export function createDesignMapClient(options={}){
  let storage;
  try{storage='storage' in options?options.storage:globalThis.localStorage;}catch{}
  let roomId=entrance;
  let layout=designMapRoom(roomId),x=layout.span/2,y=layout.span/2,revision=0;
  try{
    const s=JSON.parse(storage?.getItem(saveKey)??'null');
    const saved=designMapRoom(s?.room);
    if(saved&&Number.isSafeInteger(s.x)&&Number.isSafeInteger(s.y)&&saved.canStand(s.x,s.y)){
      roomId=s.room;layout=saved;x=s.x;y=s.y;
    }
  }catch{}
  function nearby(){
    return layout.doors.find(d=>d.exit&&Math.abs(d.x-x)+Math.abs(d.y-y)<=5);
  }
  function view(){
    const room=rooms.get(roomId),door=nearby();
    return {revision,room:roomId,roomLabel:room.location===room.name?room.name:room.location+' · '+room.name,
      bounds:{minX:0,minY:0,maxX:layout.span,maxY:layout.span},avatar:{x,y,height:layout.baseAt(x,y),name:'Gravy Guy'},
      designSource:source,designGeometry:layout,
      landmarks:layout.doors.map(d=>({id:'door:'+d.destination,x:d.x,y:d.y,label:d.exit?d.label:'Arrival from '+d.label})),
      offers:door?[{action:'door:'+door.destination,label:'Enter '+door.label}]:[]};
  }
  function save(){
    revision++;
    try{storage?.setItem(saveKey,JSON.stringify({room:roomId,x,y}));}catch{}
  }
  function input(action){
    if(Object.hasOwn(vectors,action)){
      const [dx,dy]=vectors[action];
      const startX=x,startY=y;
      ({x,y}=stepDesignAvatar(layout,x,y,dx,dy));
      if(x!==startX||y!==startY)save();
    }else{
      const door=nearby();
      if(door&&(action==='interact'||action==='door:'+door.destination)){
        const next=designMapRoom(door.destination),arrival=next.doors.find(d=>d.destination===roomId);
        roomId=door.destination;layout=next;
        x=arrival.x;y=arrival.y;
        save();
      }
    }
    return view();
  }
  return {open:view,retry:view,input};
}
