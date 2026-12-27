export const TUTORIAL_ID='engine-tutorial';
export const TUTORIAL_BENCH_HEIGHT=62;
export const TUTORIAL_GATE=Object.freeze({id:'engine-tutorial-gate',name:'Engine tutorial',x:1160,y:430,z:-128});

const floor=430, firstX=180, firstZ=110, strideX=204, strideZ=232, halfDepth=76;
const roomX=index=>firstX+strideX*index;
const rowZ=row=>firstZ+strideZ*row;
const rowY=row=>floor-Math.floor(row/2)*48;
const neutral='#8bcac7';

// Successive categories meet at the west gallery. Each category's rooms run
// east along the same deck. The gallery ramp joins even the elevated floors.
export function createTutorialMap(catalog){
  const rooms=[],floors=[],walls=[],junctions=[];
  function slab(id,minX,maxX,minZ,maxZ,y,gradeZ=0,color=neutral){
    floors.push({id,minX,maxX,minZ,maxZ,floor:y,thickness:8,gradeZ,color});
  }
  const rows=catalog.categories.map((category,index)=>{
    const lessons=catalog.lessons.filter(lesson=>lesson.category===category.id);
    const z=rowZ(index),y=rowY(index),color=category.color??neutral;
    const row={id:category.id,title:category.title,x:38,z,y,color,start:rooms.length,count:lessons.length};
    for(const [column,lesson] of lessons.entries()){
      const x=roomX(column);
      const title=lesson.number?lesson.number+' · '+lesson.title:lesson.title;
      const room={id:lesson.id,title,category:category.id,color,x,y,z,row:index,column,
        station:lesson.station==='movement',property:lesson.property??null,related:lesson.related??[]};
      rooms.push(room);
      if(room.station)for(const lane of [-1,0,1]){
        const center=x+lane*44;
        slab('tutorial-bench-'+room.id+'-'+lane,center-13,center+13,z-65,z+17,y-TUTORIAL_BENCH_HEIGHT);
        floors.at(-1).displayBench=true;
      }
      // Leave a broad central opening on both axes: no jump or blink is required.
      for(const side of [-1,1]){
        walls.push({x:x+side*65,z:z-halfDepth+2,halfWidth:23,halfDepth:2,top:y-21});
        walls.push({x:x+side*65,z:z+halfDepth-2,halfWidth:23,halfDepth:2,top:y-21});
        for(const end of [-1,1])walls.push({x:x+side*96,z:z+end*54,halfWidth:2,halfDepth:17,top:y-34});
      }
    }
    const end=roomX(Math.max(0,lessons.length-1))+100;
    slab('tutorial-'+row.id,0,end,z-halfDepth,z+halfDepth,y,0,color);
    if(index){
      const oldZ=rowZ(index-1),oldY=rowY(index-1);
      slab('tutorial-gallery-'+index,0,77,oldZ+halfDepth,z-halfDepth,oldY,y-oldY,color);
    }
    return row;
  });
  // Each adjacent pair with a shared lesson gets a second, walkable crossing.
  // Crossing the landing lets the actor choose either of the two lessons.
  for(let i=1;i<rows.length;i++){
    const upper=rooms.slice(rows[i].start,rows[i].start+rows[i].count);
    const lower=rooms.slice(rows[i-1].start,rows[i-1].start+rows[i-1].count);
    let pair;
    for(const a of lower){
      const b=upper.find(b=>a.related.includes(b.id)||b.related.includes(a.id));
      if(b){pair=[a,b];break;}
    }
    if(!pair)continue;
    const [a,b]=pair,column=Math.min(a.column,b.column),x=roomX(column),z=(a.z+b.z)/2;
    slab('tutorial-crossing-'+i,x-30,x+30,a.z+halfDepth,b.z-halfDepth,a.y,b.y-a.y,b.color);
    junctions.push({id:'tutorial-crossing-'+i,x,z,y:(a.y+b.y)/2,from:a.id,to:b.id,title:a.title+' / '+b.title});
  }
  const width=Math.max(...floors.map(p=>p.maxX)),maxZ=rows.at(-1).z+halfDepth;
  return {id:TUTORIAL_ID,name:'Engine tutorial',campaign:"World’s Fastest",description:'Walk east through a lesson series. The west gallery joins the categories. Use a room to meet its instructor.',
    engineTutorial:true,spawn:[firstX,floor],exit:null,next:null,platforms:[[0,floor,width]],
    tutorial:{rooms,rows,junctions},space:{floor,minX:0,width,minZ:firstZ-halfDepth,maxZ,radius:12,
      spawnZ:firstZ+26,plates:floors,solids:walls,gravityFluid:{bottom:floor+200}}};
}

export function tutorialRoomAt(map,actor){
  const area=map?.tutorial;
  if(!area||!actor)return null;
  const rowIndex=Math.round((actor.z-firstZ)/strideZ);
  const row=area.rows[rowIndex];
  if(!row || Math.abs(actor.z-row.z)>halfDepth || Math.abs(actor.y-row.y)>76)return null;
  const column=Math.round((actor.x-firstX)/strideX);
  if(column<0||column>=row.count)return null;
  const room=area.rooms[row.start+column];
  return Math.abs(actor.x-room.x)<=98?room:null;
}
export function tutorialJunctionAt(map,actor){
  return map?.tutorial?.junctions.find(j=>Math.abs(actor.z-j.z)<=34 && Math.abs(actor.x-j.x)<=30 && Math.abs(actor.y-j.y)<50)??null;
}
export function atTutorialExit(map,actor){
  return Boolean(map?.engineTutorial && Math.hypot(actor.x-38,actor.z-firstZ)<=24 && Math.abs(actor.y-floor)<48);
}
export function atTutorialGate(actor){
  return actor && Math.hypot(actor.x-TUTORIAL_GATE.x,actor.z-TUTORIAL_GATE.z)<=44 && Math.abs(actor.y-TUTORIAL_GATE.y)<=48;
}
