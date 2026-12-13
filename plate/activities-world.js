import {locusReading as locusText} from './locus-canvas.js';
import {getArcadeLook} from './arcade-look.js';
import {PROOF_MAP, PROOF_COURSE, proofPosition, buildProofCourseScene} from './demo-proof-course.js';
import {arcadeColors,arcadeFinish,courseColors,swatchCss} from './arcade-palette.js';

const floor=430, metre=29, originX=320;
const activityInk=getArcadeLook()==='vanilla'?{board:'#101c27',heading:'#66ffff',text:'#dbe4eb',turn:'#d2c899',action:'#f4c57d'}:{
  board:swatchCss(arcadeFinish(arcadeColors.blue).shadow),heading:swatchCss(arcadeColors.cyan),
  text:swatchCss(arcadeColors.wire),turn:swatchCss(arcadeFinish(arcadeColors.green).shine),action:swatchCss(arcadeFinish(arcadeColors.orange).accent)
};
export const RAT_RACE_GATES=[[-2,4],[2,8],[0,12]];
const role='Local player', steward='Course steward';
const finishCount=n=>n+(n===1?' finish':' finishes');
export function houseResults(app){
  if(app?.room!=='house'||!app.housing?.residents?.includes(role)||!app.housing.uses)return null;
  const results=Array.isArray(app.results)?app.results:[];
  return {finishes:Number.isSafeInteger(app.rep)?app.rep:0,rows:results.slice(-5).reverse().map(r=>{
    const title=r.kind==='course'?'Four-Gate Course':r.kind==='challenge'?'Title challenge':r.kind==='defense'?'Title defense':'Rat Race';
    const seconds=Number.isFinite(r.elapsedMs)?' · '+(r.elapsedMs/1000).toFixed(2)+' s':'';
    return title+seconds;
  })};
}
const interiorMap = (room, name, description, maxZ) => ({
  id:'world-'+room, worldActivity:room, name, campaign:'World’s Fastest', description,
  spawn:[originX,floor], platforms:[[0,floor,640]], exit:null, next:null,
  space:{floor,width:640,minZ:-232,maxZ,radius:16,spawnZ:0,solids:[]}
});
export const WORLD_ACTIVITY_MAPS = [
  PROOF_MAP,
  interiorMap('rat','Rat Race · Jungle trial','Cross the three lit gates in order.',580),
  interiorMap('house','Jungle Skybox','Visit the race house and inspect its titleholder.',290),
  interiorMap('cloud','Turn Cloud','Take a scripted turn in the cloud.',290)
];
export function activityMapId(room) {
  return WORLD_ACTIVITY_MAPS.find(map=>map.worldActivity===room)?.id ?? null;
}
export function activityPose(room, pose) {
  if (!pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.z)) return null;
  return room==='course' ? proofPosition(pose.x,pose.z) : {
    x:originX+pose.x*metre/1000,y:floor-(pose.y || 0)*metre/1000,z:pose.z*metre/1000
  };
}
export function activitySummary(frame) {
  const app=frame?.app;
  if (!app) return '';
  if (app.room==='house') return 'Titleholder '+app.houseOwner+' · Visits '+app.visits+
    ' · Display uses '+(app.housing?.uses || 0);
  if (app.room==='cloud') return 'Turn '+(app.turn || 0)+' · '+(app.lastMove || 'Ready');
  if (!['rat','course'].includes(app.room)) return '';
  const pack=frame.packRace;
  const parts=[(app.racing?'Gate ':'Finished · Gate ')+(app.gate || 0)+' / '+(app.room==='course'?4:3),
    ((app.elapsed || 0)/1000).toFixed(app.room==='course'?2:1)+' s'];
  if (pack?.rank && pack.population) parts.push('Place '+pack.rank+' of '+pack.population);
  if (app.room==='course' && app.courseBest) parts.push('Best '+(app.courseBest.elapsedTicks*.02).toFixed(2)+' s');
  if (app.matchOutcome && app.room==='rat') parts.push(app.matchOutcome);
  return parts.join(' · ');
}
export function activityCoordinates(plateActor) {
  return {x:Math.round((plateActor.x-originX)*1000/metre),y:Math.round((floor-plateActor.y)*1000/metre),
    z:Math.round(plateActor.z*1000/metre)};
}
// The strings match the same-origin World authority's action vocabulary.
export function activityActions(frame, {local=false,load='open',rate=120}={}) {
  const app=frame?.app || {room:'world'};
  if (app.room==='world') return [['Four-Gate Proof Course','enterCourse'],['Rat Race · Jungle trial','enterRace'],['Visit Jungle Skybox','enterHouse'],
    ...(local ? [['Turn Cloud','enterCloud'],
      load==='crowded' ? ['Open area','load:open'] : ['Crowded · 5 Hz','load:crowded'],
      ...(rate<=5 ? [['Limit Break','limitBreak']] : [])] : [])];
  const actions=[];
  if (app.room==='course' && !app.racing) actions.push(['Race again','enterCourse']);
  if (app.room==='house') {
    const resident=app.housing?.residents?.includes(role), owner=app.houseOwner===role;
    if (resident) actions.push(['Use house display','useHouse']);
    if (!owner) actions.push([app.housing?.away?'Recall steward':'Send steward on a mission','mission']);
    if (resident && !app.housing?.away) {
      actions.push([owner?'Defend title':'Challenge titleholder','defend']);
      if (!owner) actions.push([app.housing.offer?'Accept title trade':'Request title trade','trade']);
    }
  }
  if (app.room==='cloud') {
    for (const move of ['Step','Grab','Punch']) actions.push([move,'cloud:'+move]);
    if (local) actions.push(['Limit Break','limitBreak'],[app.witness?'View inside':'Watch outside','witness']);
  }
  actions.push(['Return to outer body','leaveRoom']);
  return actions;
}

export function buildWorldActivity(T,stage,own,box,map,doc) {
  const room=map.worldActivity;
  const cyan=arcadeFinish(arcadeColors.cyan),blue=arcadeFinish(arcadeColors.blue);
  const orange=arcadeFinish(arcadeColors.orange),green=arcadeFinish(arcadeColors.green);
  if (room==='course') return buildProofCourseScene(T,stage,own,box);
  const mat = tint=>own(new T.MeshStandardMaterial({color:tint,roughness:.9,flatShading:true}));
  const mats=new Map();
  const finish=tint=>{
    if (!mats.has(tint)) mats.set(tint,mat(tint));
    return mats.get(tint);
  };
  function mesh(shape, material, x,y,z,sx=1,sy=1,sz=1) {
    const part=new T.Mesh(shape,material);
    part.position.set(originX+x*metre,-floor+y*metre,z*metre);
    part.scale.set(sx*metre,sy*metre,sz*metre);
    stage.add(part);
    return part;
  }
  function beam(material,a,b,thickness) {
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz);
    const bar=mesh(box,material,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,thickness,len,thickness);
    bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx/len,dy/len,dz/len));
    return bar;
  }
  const {minZ,maxZ,width}=map.space;
  // Keep floor slabs individually visible to the same three distance fields as the arcade.
  const columns=8, rows=Math.ceil((maxZ-minZ)/100);
  const w=width/columns/metre, d=(maxZ-minZ)/rows/metre;
  for (let j=0;j<rows;j++) for (let i=0;i<columns;i++) {
    const tile=mesh(box,finish(courseColors.paving[(i+j)%2]),(i+.5)*w-originX/metre,-.13,
      minZ/metre+(j+.5)*d,w,.26,d);
    tile.userData.staticGround=true;
  }
  const gates=[];
  if (room==='rat') {
    for (const [x,z] of RAT_RACE_GATES) {
      const material=mat(blue.accent);
      gates.push(material);
      const front=[[-1.15,0],[-1.15,2.1],[-.62,2.65],[.62,2.65],[1.15,2.1],[1.15,0]];
      for (let i=0;i<front.length;i++) {
        const [dx,y]=front[i], from=[x+dx,y,z], back=[x+dx,y,z+.28];
        beam(material,from,back,.055);
        if (i) {
          const [sx,sy]=front[i-1];
          beam(material,[x+sx,sy,z],from,.085);
          beam(material,[x+sx,sy,z+.28],back,.055);
        }
      }
    }
    for (let z=0;z<14;z+=1.7) for (const x of [-3.8,3.8]) {
      mesh(box,finish(cyan.edge),x,.022,z+.4,.055,.035,.8).userData.staticGround=true;
    }
  } else if (room==='house') {
    // The four-sided body, roof and door reproduce the Jungle Skybox profile.
    const wall=own(new T.CylinderGeometry(2,2,1.8,4,1,false,Math.PI/4));
    const roof=own(new T.CylinderGeometry(.08,2.1,.91,4,1,false,Math.PI/4));
    mesh(wall,finish(blue.edge),0,.90,4);
    mesh(roof,finish(cyan.enamel),0,2.255,4);
    mesh(box,finish(blue.dark),0,.49,4-1.42,.68,.98,.05);
    const swatch=arcadeFinish(arcadeColors.cyan),cx=2.35,cz=2.60;
    mesh(box,finish(swatch.dark),cx,.54,cz,.48,1.08,.45);
    mesh(box,finish(swatch.enamel),cx,1.43,cz,2.0,1.42,.22);
    mesh(box,finish(swatch.accent),cx,.74,cz-.12,1.83,.045,.04);
    const sign=doc.createElement('canvas');sign.width=256;sign.height=176;
    const ink=sign.getContext('2d'),texture=own(new T.CanvasTexture(sign));
    texture.magFilter=T.NearestFilter;texture.minFilter=T.LinearFilter;
    const board=mesh(own(new T.PlaneGeometry(1.83,1.26)),own(new T.MeshBasicMaterial({map:texture})),cx,1.43,cz-.12);
    board.rotation.y=Math.PI;
    board.userData.frozenCabinetScreen=true;
    let drawn=null;
    return (_,activity)=>{
      const record=activity?.houseResults,signature=JSON.stringify(record??null);
      if(signature===drawn)return;
      drawn=signature;ink.fillStyle=activityInk.board;ink.fillRect(0,0,256,176);
      ink.fillStyle=activityInk.heading;ink.font='bold 17px monospace';locusText.fill(ink,'JUNGLE SKYBOX',12,26);
      ink.fillStyle=activityInk.text;ink.font='14px monospace';
      if(record){
        locusText.fill(ink,finishCount(record.finishes),12,52);
        record.rows.forEach((line,i)=>locusText.fill(ink,line,12,75+18*i,232));
      }else locusText.fill(ink,'Resident results display',12,58,232);
      texture.needsUpdate=true;
    };
  } else if (room==='cloud') {
    const rails=finish(green.edge), spots=own(new T.SphereGeometry(1,9,7));
    const firstRail=stage.children.length;
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4, b=(i+1)*Math.PI/4;
      beam(rails,[4*Math.cos(a),.04,2+4*Math.sin(a)],[4*Math.cos(b),.04,2+4*Math.sin(b)],.055);
    }
    for (let i=-3;i<=3;i++) {
      beam(finish(cyan.enamel),[-3,.03,i+2],[3,.03,i+2],.035);
      beam(finish(cyan.enamel),[i,.03,-1],[i,.03,5],.035);
    }
    const interior=stage.children.slice(firstRail);
    const haze=own(new T.MeshStandardMaterial({color:cyan.shine,transparent:true,opacity:.23,depthWrite:false}));
    const cloud=[];
    for (let i=0;i<10;i++) {
      const a=i*2*Math.PI/10;
      const puff=mesh(spots,haze,Math.cos(a)*1.1,1.45+Math.sin(a)*.45,5,.6,.55,.6);
      puff.userData.translatedActivity=true;
      cloud.push({puff,offsetX:puff.position.x-originX});
    }
    function caption(color) {
      const canvas=doc.createElement('canvas');
      canvas.width=384;canvas.height=56;
      const ink=canvas.getContext('2d'), texture=own(new T.CanvasTexture(canvas));
      texture.magFilter=T.NearestFilter;
      const sprite=new T.Sprite(own(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false})));
      sprite.scale.set(142,21,1);
      sprite.userData.translatedActivity=true;
      sprite.visible=false;
      stage.add(sprite);
      let previous=null;
      function show(text,x,y,z) {
        sprite.visible=true;
        sprite.position.set(x,y,z);
        if (previous===text) return;
        previous=text;
        ink.clearRect(0,0,384,56);
        ink.font='600 28px monospace';ink.textAlign='center';ink.textBaseline='middle';
        ink.strokeStyle=activityInk.board;ink.lineWidth=5;
        locusText.stroke(ink,text,192,28,376);
        ink.fillStyle=color;locusText.fill(ink,text,192,28,376);
        texture.needsUpdate=true;
      }
      return {sprite,show};
    }
    const turnLabel=caption(activityInk.turn), actionLabel=caption(activityInk.action);
    const pulse=mesh(spots,finish(orange.accent),0,1,5,.40,.40,.40);
    pulse.userData.translatedActivity=true;
    pulse.visible=false;
    return (_completed,activity,actor)=>{
      const outside=activity?.witness===true && Boolean(actor);
      for (const line of interior) line.visible=!outside;
      const x=outside ? actor.x : originX, z=outside ? actor.z : 5*metre;
      for (const {puff,offsetX} of cloud) {puff.position.x=x+offsetX;puff.position.z=z;}
      if (outside) turnLabel.show('OUTSIDE / TURN '+(activity.turn ?? 0),x,-floor+3.5*metre,z);
      else turnLabel.sprite.visible=false;
      const age=activity?.actionAge;
      pulse.visible=Boolean(activity?.lastMove) && Number.isFinite(age) && age>=0 && age<.9;
      if (pulse.visible) {
        const hop=Math.sin(Math.PI*age/.9);
        pulse.position.set(x+1.55*hop*metre,-floor+(1+1.4*hop)*metre,z);
        actionLabel.show(activity.lastMove,x+1.7*hop*metre,-floor+(2+1.6*hop)*metre,z);
      } else actionLabel.sprite.visible=false;
    };
  }
  let previous=-1;
  return (completed=0)=>{
    if (previous===completed) return;
    previous=completed;
    gates.forEach((material,i)=>material.color.setHex(i<completed?green.accent:i===completed?orange.accent:blue.accent));
  };
}

// The reference recording crossed gates on ticks 3, 7, 12 and 16. A course
// input changes one cardinal cell per accepted 20 ms slot, just as on the host.
const referenceCells=[[0,2],[1,2],[2,2],[3,2],[3,1],[4,1],[5,1],[6,1],
  [6,2],[6,3],[7,3],[8,3],[9,3],[9,2],[10,2],[11,2],[12,2]];
const directions={east:[1,0],west:[-1,0],north:[0,-1],south:[0,1],wait:[0,0]};

export function createActivityPractice() {
  let current=null, start=0, slot=0, held=new Map(), queue=[], moves=[], bestRecord=null;
  let results=[];
  let houseOwner=steward, housing={residents:[steward],away:false,uses:0,offer:null,history:[],challengeTargetTicks:1680};
  let visits=0, rep=0, cloudProgress={turn:0,grabs:0,strikes:0};
  const nowValue=now=>Number.isFinite(now)?now:performance.now();
  function enter(room,now,kind='regular') {
    if (!activityMapId(room)) return null;
    start=nowValue(now); slot=0; held.clear(); queue=[]; moves=[];
    const app={room,gate:0,racing:room==='course'||room==='rat',won:false,elapsed:0,splits:[],matchKind:kind,
      ...cloudProgress,witness:false,lastMove:'',courseBest:bestRecord,courseReplay:bestRecord,housing,houseOwner,rep,results,visits:room==='house'?++visits:visits};
    const spawn=room==='course'?PROOF_COURSE.spawn:{x:0,z:kind==='challenge'?-700:0};
    current={practice:true,app,actor:{...spawn,y:0},course:room==='course'?PROOF_COURSE:null,
      tick:0,ghost:null,replay:bestRecord,notice:''};
    return current;
  }
  function clearInput() { held.clear(); queue=[]; }
  function input(direction,down,now) {
    if (current?.app.room!=='course' || !current.app.racing || !Object.hasOwn(directions,direction)) return;
    advanceCourse(nowValue(now));
    if (!current.app.racing) return;
    if (!down) { held.delete(direction); return; }
    if (held.has(direction)) return;
    held.set(direction,nowValue(now));
    if (queue.length<16) queue.push(direction);
  }
  function remember(event) {
    housing.history.push({tick:current.tick,action:event});
    if (housing.history.length>16) housing.history.shift();
  }
  function finishResult(kind,elapsedMs,outcome){
    results.push({kind,elapsedMs:Math.round(elapsedMs),outcome,tick:current.tick});
    if(results.length>12)results.shift();
  }
  function finishRat() {
    const app=current.app, previous=houseOwner;
    const exceeded=app.elapsed*120/1000>housing.challengeTargetTicks;
    let outcome;
    if (app.matchKind==='challenge' && exceeded) outcome='Challenge finished · incumbent retained deed';
    else if (app.matchKind==='defense' && exceeded) {
      houseOwner=steward; housing.residents=[steward]; housing.away=false; housing.offer=null;
      outcome='Defense finished · steward holds deed';
    } else if (housing.away && previous!==role) {
      housing.residents=[previous,role];
      outcome='Finish recorded · house use earned';
    } else {
      houseOwner=role;
      if (previous!==role) { housing.residents=[role]; housing.offer=null; housing.away=false; }
      outcome=previous===role?'Finish recorded · training title retained':'Finish recorded · training title: Jungle Skybox';
    }
    app.houseOwner=houseOwner; app.matchOutcome=outcome; app.racing=false; app.won=true; app.rep=++rep;
    current.notice=outcome; remember(outcome);finishResult(app.matchKind,app.elapsed,outcome);
  }
  function finishCourse() {
    const app=current.app, record={courseId:PROOF_COURSE.id,elapsedTicks:slot,splits:[...app.splits]};
    if (!app.courseBest || slot<app.courseBest.elapsedTicks) app.courseBest=record;
    if (moves && (!bestRecord || slot<bestRecord.elapsedTicks)) {
      bestRecord={...record,encoding:'cell7-tick-v1',moves};
      current.replay=app.courseReplay=bestRecord;
    }
    app.racing=false; app.won=true; app.rep=++rep; app.matchOutcome='Four gates complete';
    finishResult('course',slot*PROOF_COURSE.tickMs,app.matchOutcome);
    current.notice=app.matchOutcome; clearInput();
  }
  function advanceCourse(now) {
    const app=current.app, actor=current.actor;
    const target=Math.max(slot,Math.floor((now-start)/PROOF_COURSE.tickMs));
    const last=[...held].at(-1);
    const maxColumn=PROOF_COURSE.bounds.maxX/PROOF_COURSE.stepMm;
    const maxRow=PROOF_COURSE.bounds.maxZ/PROOF_COURSE.stepMm;
    while (app.racing && slot<target) {
      if (!queue.length && !last) {slot=target; break;}
      slot++;
      const direction=queue.shift() || (start+slot*PROOF_COURSE.tickMs-last[1]>=220 ? last[0] : 'wait');
      const [dx,dz]=directions[direction];
      const column=actor.x/PROOF_COURSE.stepMm+dx, row=actor.z/PROOF_COURSE.stepMm+dz;
      if ((!dx&&!dz)||column<0||column>maxColumn||row<0||row>maxRow) {
        // Waiting or leaning into an edge cannot change a later slot if
        // that same input remains held after the repeat delay.
        if (!queue.length && last && direction===last[0]) slot=target;
        continue;
      }
      const before=actor.x;
      actor.x=column*PROOF_COURSE.stepMm; actor.z=row*PROOF_COURSE.stepMm;
      if (moves?.length===2048) moves=null;
      moves?.push(slot*128+row*(maxColumn+1)+column);
      const gate=PROOF_COURSE.gates[app.gate];
      if (before<gate.x && actor.x>=gate.x && actor.z===gate.z) {
        app.gate++; app.splits.push(slot);
        if (app.gate===PROOF_COURSE.gates.length) finishCourse();
      }
    }
    app.elapsed=slot*PROOF_COURSE.tickMs;
    // During a personal-best attempt compare against the record present when it started.
    const prior=runGhost;
    let column,row;
    if (!prior) [column,row]=referenceCells[Math.min(slot,referenceCells.length-1)];
    else {
      let low=0,high=prior.moves.length;
      while (low<high) {
        const mid=Math.floor((low+high)/2);
        if (Math.floor(prior.moves[mid]/128)<=slot) low=mid+1; else high=mid;
      }
      const cell=low?prior.moves[low-1]%128:26;
      column=cell%13; row=Math.floor(cell/13);
    }
    current.ghost={x:column*PROOF_COURSE.stepMm,y:0,z:row*PROOF_COURSE.stepMm,source:prior?'personal':'reference'};
  }
  let runGhost=null;
  function enterActivity(room,now,kind) {
    runGhost=bestRecord;
    return enter(room,now,kind);
  }
  function update(now,plateActor) {
    if (!current) return null;
    now=nowValue(now);
    const app=current.app;
    current.tick=Math.max(0,Math.floor((now-start)*120/1000));
    if (app.room==='course') { if (app.racing) advanceCourse(now); return current; }
    if (!plateActor || !Number.isFinite(plateActor.x) || !Number.isFinite(plateActor.z)) return current;
    current.actor=activityCoordinates(plateActor);
    if (app.room==='rat' && app.racing) {
      app.elapsed=Math.max(0,now-start);
      const [x,z]=RAT_RACE_GATES[app.gate];
      if ((current.actor.x-x*1000)**2+(current.actor.z-z*1000)**2<=1500**2) {
        if (++app.gate===RAT_RACE_GATES.length) finishRat();
      }
    }
    return current;
  }
  function admitCloudTurn(tick, clock) {
    const app=current?.app;
    if (app?.room!=='cloud' || !app.pendingTurn) return '';
    const move=app.pendingTurn;
    app.pendingTurn=''; app.lastMove=move; app.turn=++cloudProgress.turn;
    if (move==='Grab') app.grabs=++cloudProgress.grabs;
    if (move==='Punch') app.strikes=++cloudProgress.strikes;
    app.actionAt=clock;
    app.resolvedAction={seq:app.turn,kind:move,tick,site:'rat'};
    current.notice=move+' resolved · turn '+app.turn;
    return move;
  }
  function action(command,now) {
    if (command==='leaveRoom') { clearInput(); current=null; }
    else if (command==='enterCourse') return enterActivity('course',now);
    else if (command==='enterRace') return enterActivity('rat',now);
    else if (command==='enterHouse') return enterActivity('house',now);
    else if (current) {
      const app=current.app, resident=housing.residents.includes(role),owner=houseOwner===role;
      if (command==='mission' && !owner && app.room==='house') {
        housing.away=!housing.away; current.notice=housing.away?'Steward away on mission':'Steward returned';
      } else if (command==='useHouse' && resident && app.room==='house') {
        housing.uses++; current.notice='Jungle Skybox display · '+finishCount(rep); remember('House display used');
      } else if (command==='defend' && resident && !housing.away && app.room==='house') {
        return enterActivity('rat',now,owner?'defense':'challenge');
      } else if (command==='trade' && resident && !owner && !housing.away && app.room==='house') {
        if (!housing.offer) { housing.offer={from:houseOwner,to:role}; current.notice='Steward offered continued residency in exchange for the title'; }
        else { housing.residents=[role,houseOwner]; app.houseOwner=houseOwner=role; housing.offer=null; current.notice='Title transferred'; }
        remember(current.notice);
      } else if (app.room==='cloud' && !app.pendingTurn && ['cloud:Step','cloud:Grab','cloud:Punch'].includes(command)) {
        app.pendingTurn=command.slice(6);
      } else if (command==='witness' && app.room==='cloud') {
        app.witness=!app.witness;
      }
    }
    return current;
  }
  function snapshotApp() {
    const room = current?.app.room ?? 'world';
    const app = {room, houseOwner, housing, visits, rep, results:results.slice(), ...cloudProgress, pendingTurn:'', racing:false};
    if (current) {
      for (const key of ['gate','racing','won','elapsed','matchKind','matchOutcome','turn','lastMove','pendingTurn','witness','actionAt','resolvedAction']) {
        if (current.app[key] !== undefined) app[key] = current.app[key];
      }
    }
    return app;
  }
  function restoreHouse(record){
    const {holder,residents}=record;
    if(holder){
      houseOwner=holder;
      housing.residents=[...residents];
      housing.away=record.away;
      housing.offer=null;
    }
  }
  function registerJungle(record,tick){
    const {ticket}=record;
    const peaks=ticket.kind==='advance';
    if(ticket.full && !peaks)restoreHouse(record);
    const outcome=(peaks?'Peaks · ':'')+(ticket.full?'Place ':'Practice place ')+ticket.place;
    results.push({kind:'rat',tick,elapsedMs:Math.round(ticket.ticks*1000/120),outcome});
    if(results.length>12)results.shift();
    if(!peaks)rep++;
  }
  function restore(snapshot,now) {
    const app=snapshot?.app, room=app?.room;
    const pose=snapshot?.session?.actor;
    if (!['world','rat','house','cloud'].includes(room)||!['x','y','z'].every(axis=>Number.isSafeInteger(pose?.[axis]))) return null;
    const resident=id=>id===role || id===steward ||
      (typeof id==='string' && /^jungle-(?:[1-9][0-9]?|100)$/.test(id));
    houseOwner=resident(app.houseOwner)?app.houseOwner:steward;
    housing={residents:[houseOwner],away:false,uses:0,offer:null,history:[],challengeTargetTicks:1680};
    if (Array.isArray(app.housing?.residents)) {
      if (Array.isArray(app.housing.history)) housing.history=app.housing.history.slice();
      if (Number.isSafeInteger(app.housing.challengeTargetTicks) && app.housing.challengeTargetTicks>=0)
        housing.challengeTargetTicks=app.housing.challengeTargetTicks;
      housing.residents=[...new Set([houseOwner,...app.housing.residents.filter(resident)])].slice(0,2);
      housing.away=app.housing.away===true;
      housing.uses=Math.max(0,Number.isSafeInteger(app.housing.uses)?app.housing.uses:0);
      housing.offer=app.housing.offer?.to===role?{from:houseOwner,to:role}:null;
    }
    visits=Number.isSafeInteger(app.visits)?Math.max(0,app.visits-(room==='house'?1:0)):0;
    rep=Number.isSafeInteger(app.rep)?Math.max(0,app.rep):0;
    results=Array.isArray(app.results)?app.results.filter(r=>r&&typeof r==='object').slice(-12):[];
    cloudProgress=Object.fromEntries(['turn','grabs','strikes'].map(key=>
      [key,Number.isSafeInteger(app[key]) && app[key]>=0 ? app[key] : 0]));
    if (room==='world') { clearInput(); current=null; return null; }
    const state=enterActivity(room,now,['regular','challenge','defense'].includes(app.matchKind)?app.matchKind:'regular');
    state.actor={x:pose.x,y:pose.y,z:pose.z};
    state.app.gate=Math.min(3,Math.max(0,Number.isInteger(app.gate)?app.gate:0));
    state.app.won=app.won===true || (room==='rat' && state.app.gate===3);
    state.app.racing=room==='rat' && !state.app.won && app.racing!==false;
    if (typeof app.matchOutcome==='string') state.app.matchOutcome=app.matchOutcome;
    state.app.elapsed=Number.isFinite(app.elapsed)?Math.max(0,app.elapsed):0;
    state.tick=Math.floor(state.app.elapsed*120/1000);
    start-=state.app.elapsed;
    state.app.witness=room==='cloud' && app.witness===true;
    if (Number.isFinite(app.actionAt)) state.app.actionAt=app.actionAt;
    if (app.resolvedAction) state.app.resolvedAction=app.resolvedAction;
    const cloudMoves=['Step','Grab','Punch'];
    state.app.lastMove=cloudMoves.includes(app.lastMove)?app.lastMove:'';
    if (room==='cloud' && cloudMoves.includes(app.pendingTurn)) {
      state.app.pendingTurn=app.pendingTurn;
    }
    return state;
  }
  return {enter:enterActivity,action,input,update,admitCloudTurn,clearInput,restore,snapshotApp,restoreHouse,registerJungle,state:()=>current};
}
