// A tabletop New Yokosuka Harbor. AiAi walks the office and weighs down the
// dispatch controls. The forklift stays on the other side of the yard fence.
const concrete=0xa4a59b,quay=0x777c76,steel=0x65777a,ochre=0xde973a,cream=0xf1ddad,
  blue=0x547a94,red=0xb14d3b,ink=0x303e43,green=0x669885;
const cargoWall={x:1690,z:305,width:314,depth:240};
const pickup={x:1360,z:240},bay={x:2080,z:635};
const forkOffset=102;
const stations=[
  ['roster',804,128,650,'office-balcony','Shift roster'],
  ['clock',510,0,330,'harbor-quay','Factory clock'],
  ['morning',792,0,380,'harbor-quay','Morning dispatch drawer'],
  ['afternoon',888,0,380,'harbor-quay','Afternoon dispatch drawer'],
  ['console',1550,116,966,'dispatch-deck','Fork lift and lower pedal'],
  ['west',1492,116,966,'dispatch-deck','Diagonal-striped left pedal'],
  ['east',1608,116,966,'dispatch-deck','Diagonal-striped right pedal'],
  ['north',1550,116,908,'dispatch-deck','Arrow toward ship'],
  ['south',1550,116,1024,'dispatch-deck','Arrow toward dock'],
  ['punch',1190,0,790,'harbor-quay','Shift punch clock'],
  ['truck',1250,0,365,'harbor-quay','Harbor forklift'],
  ['load',pickup.x+forkOffset,0,pickup.z,'harbor-quay','Two-stripe cargo pallet'],
  ['bay',bay.x+forkOffset,0,bay.z,'harbor-quay','Warehouse three receiving square'],
  ['wrongBay',bay.x+forkOffset,0,255,'harbor-quay','Warehouse one receiving square'],
  ['ship',1310,0,78,'harbor-quay','Moored freighter'],
  ['gantry',1870,0,82,'harbor-quay','Cargo crane'],
  ['warehouse',318,0,200,'harbor-quay','Warehouse eight siding'],
  ['cargoStack',cargoWall.x,0,cargoWall.z,'harbor-quay','Corrugated cargo stack']
];
const props=stations.map(([key,,,,plate,label])=>({
  key,label,point:key,plate,group:key==='load'?'pickups':'fixtures',
  meshes:['harbor-'+key,...(key==='truck'?['harbor-forks']:key==='punch'?['harbor-green-lamp']:[])]
}));

function layout({point,floor,block}) {
  floor('harbor-quay',0,0,2350,1160,0,concrete,0,0,42);
  floor('office-gangway',160,555,500,124,0,steel,128,0,12);
  floor('office-balcony',660,540,340,170,128,cream,0,0,14);
  floor('dispatch-ramp',886,905,544,122,0,ochre,116,0,14);
  floor('dispatch-deck',1430,843,244,246,116,steel,0,0,14);
  block('shed','warehouse-eight',318,150,430,188,0,280,0x647b79);
  block('shed','cold-store',854,99,328,125,0,222,0x53666a);
  block('office','shift-cabin',831,541,291,18,128,92,0x586865);
  block('bales','three-containers',cargoWall.x,cargoWall.z,cargoWall.width,cargoWall.depth,0,176,0x8c5144);
  block('fence','forklift-fence',1660,753,1090,8,0,27,steel);
  block('fence','western-yard-fence',1112,437,8,640,0,27,steel);
  block('fence','yard-end',2202,755,12,12,0,48,ink);
  point('spawn',80,0,617);
  point('portal',965,0,786);
  for(const [name,x,y,z] of stations)point(name,x,y,z);
}

const drives={west:[-1,0],east:[1,0],north:[0,-1],south:[0,1]};
const keyNames=Object.keys(drives);
const near=(a,b,r)=>Math.abs(a.y-b.y)<16 && Math.hypot(a.x-b.x,a.z-b.z)<=r;
const linedUp=(truck,station)=>Math.abs(truck.x-station.x)<=23 && Math.abs(truck.z-station.z)<=22;
const alarmTicks=260;
function createRun(points) {
  let roster=false,clock=false,loaded=false,delivered=false,ticks=0,blocked=false,pedal=null,indexed=false;
  const truck={x:1250,z:365};
  function canReach(body,key){return body?.grounded && near(body,points[key],22);}
  function drive(key) {
    if(indexed)return;
    const [dx,dz]=drives[key],speed=1.25;
    let x=truck.x+dx*speed,z=truck.z+dz*speed;
    // Each painted lane has a detent. Crossing the cargo's marked axis stops
    // that pedal until the ball comes off it, so rolling inertia is forgivable.
    const goal=loaded?bay:pickup;
    const atX=dx && truck.x!==goal.x && (goal.x-truck.x)*(goal.x-x)<=0;
    const atZ=dz && truck.z!==goal.z && (goal.z-truck.z)*(goal.z-z)<=0;
    if(atX)x=goal.x;
    if(atZ)z=goal.z;
    // The body and forks face toward the receiving sheds on both axles.
    const nearStack=Math.abs(x-cargoWall.x)<cargoWall.width/2+91 &&
      Math.abs(z-cargoWall.z)<cargoWall.depth/2+47;
    blocked=nearStack || x<1200 || x>2120 || z<152 || z>687;
    if(!blocked){Object.assign(truck,{x,z});indexed=Boolean(atX || atZ);}
  }
  function advance(stage,from,to) {
    ticks++;
    const next=stage===1 && !delivered?keyNames.find(key=>canReach(to,key))??null:null;
    if(next!==pedal)indexed=false;
    pedal=next;
    blocked=false;
    if(pedal)drive(pedal);
  }
  function target(stage) {
    if(stage===0)return !roster?points.roster:!clock?points.clock:points.afternoon;
    return delivered?points.punch:points.console;
  }
  const bellOpen=()=>ticks%alarmTicks<80;
  function use(stage,body) {
    if(stage===0) {
      if(canReach(body,'roster')){roster=true;return {notice:'Harbor roster: noon lunch. The next shift at 13:00 takes the two-stripe load to Bay 3.'};}
      if(canReach(body,'clock')){clock=true;return {notice:'Factory clock: 12:45. The morning dispatch has closed; take the next shift’s card.'};}
      if(canReach(body,'morning'))return {notice:'Morning drawer: shift closed at noon. The other drawer is marked 13.'};
      if(canReach(body,'afternoon')) {
        if(!roster || !clock)return {notice:'The clerk wants both entries: the posted shift upstairs and the time on the factory wall.'};
        return {finish:points.afternoon,notice:'The clerk issues the 13:00 card for Bay 3. Go up the yellow ramp to the dispatch pedals.'};
      }
    }
    if(stage!==1)return;
    if(!delivered && canReach(body,'console')) {
      if(!loaded && linedUp(truck,pickup)){loaded=true;return {checkpoint:points.console,notice:'Forks lift the two-stripe pallet. Steer down the open aisle around the red containers, then east to Bay 3.'};}
      if(loaded && linedUp(truck,bay)){loaded=false;delivered=true;return {checkpoint:points.console,notice:'The pallet settles squarely in Bay 3. Take the shift tag back to the clock and punch it on the bell.'};}
      return {notice:loaded?'The foreman refuses this drop. Line the forks up with the three white bars at Bay 3.':'Empty forks. Align the tips beneath the marked pallet, then use the middle pedal.'};
    }
    if(delivered && canReach(body,'punch'))return bellOpen()
      ? {finish:points.punch,notice:'The bell and the punch land together. AiAi earns the harbor timecard.'}
      : {notice:'The amber clock is between chimes. Punch when the clock turns green.'};
  }
  function view(stage,body) {
    const goal=loaded?bay:pickup;
    const dx=Math.round(goal.x-truck.x),dz=Math.round(goal.z-truck.z);
    const instruction=delivered?(bellOpen()?'Green bell. Use the shift punch now.':'Return to the amber shift clock. Use it on the green bell.'):
      (blocked?'Yard obstacle. Back off this pedal and take the open aisle. ':indexed?'Lane aligned. Step off this pedal to release the brake. ':
      'Stand on an arrow to move the forklift. Step off to brake. ')+
      (loaded?'Bay 3':'Pallet')+' offset (east, toward dock): '+dx+', '+dz+'. Use the middle pedal when aligned.';
    return {harbor:{x:truck.x,z:truck.z,loaded,delivered,pedal,bell:bellOpen(),ticks,roster,clock},
      ...(stage<2?{objective:stage===1?instruction:!roster?'Climb the steel gangway and read the shift roster.':
        !clock?'Check the large wall clock downstairs.':'Choose the dispatch drawer for the next shift after 12:45.',
      canUse:stage===0?['roster','clock','morning','afternoon'].some(k=>canReach(body,k)):
        canReach(body,delivered?'punch':'console')}:{} )};
  }
  return {target,advance,use,view,reset(){pedal=null;blocked=false;indexed=false;}};
}

// Seven short bars make a numeral legible on robots and Canvas as actual
// colored mesh, independent of fonts and sprite assets.
const segments=['123456','23','12756','12734','7623','16734','165437','123','1234567','123467'];
function digit(f,n,x,y,z,unit,color) {
  const bars=[[0,2,2,.28],[1,1,.28,2],[1,-1,.28,2],[0,-2,2,.28],[-1,-1,.28,2],[-1,1,.28,2],[0,0,2,.28]];
  for(const bit of segments[n]){
    const [dx,dy,w,h]=bars[Number(bit)-1];
    f('box',x+dx*unit,y+dy*unit,z,w*unit,h*unit,unit*.3,color);
  }
}
function buildScene(model,parent,p) {
  const at=(key,fn)=>model(parent,'harbor-'+key,p[key],fn);
  const moving=mesh=>{mesh.userData.bonusMotion=true;return mesh;};
  at('roster',f=>{
    f('box',0,39,-23,102,75,7,ink);f('box',0,42,-18,91,60,3,cream);
    digit(f,1,-23,44,-14,8,ink);digit(f,3,0,44,-14,8,ink);
    for(const z of [-7,5])f('box',28,44+z,-14,19,4,3,red);
  });
  at('clock',f=>{
    f('box',0,94,-38,16,188,16,steel);f('tube',0,148,-28,101,8,101,cream,Math.PI/2);
    for(let i=0;i<12;i++){const a=i*Math.PI/6;f('box',40*Math.sin(a),148+40*Math.cos(a),-22,3,7,2,ink,0,0,-a);}
    f('box',-17,148,-18,34,4,3,ink);f('box',4,159,-17,3,25,4,red,0,0,-.34);
  });
  for(const [key,n] of [['morning',8],['afternoon',13]])at(key,f=>{
    f('box',0,19,-18,69,37,42,blue);f('box',0,29,5,47,6,7,ink);
    if(n===13)digit(f,1,-9,13,5,3.6,cream);
    digit(f,n===13?3:8,n===13?8:0,13,5,3.6,cream);
  });
  const deck={};
  for(const key of ['console',...keyNames])deck[key]=moving(at(key,f=>{
    f('box',0,2,0,39,4,39,ink);
    if(key==='console'){f('tube',0,6,0,22,5,22,ochre);return;}
    const [dx,dz]=drives[key],a=Math.atan2(dx,dz);
    f('box',-dx*3,5,-dz*3,4,2,20,cream,0,a);
    for(const side of [-1,1])f('box',dx*5+dz*side*3,5,dz*5-dx*side*3,3,2,12,cream,0,a+side*.65);
  }));
  const truck=moving(at('truck',f=>{
    for(const x of [-51,37])for(const z of [-41,41]){
      f('tube',x,28,z,56,17,56,ink,Math.PI/2);f('tube',x,28,z*1.13,23,7,23,cream,Math.PI/2);
    }
    f('box',-11,53,0,145,44,78,ochre);f('box',-55,84,0,63,29,80,ochre);
    f('box',-17,84,0,36,11,40,ink);f('box',-35,103,0,7,39,40,ink);
    for(const x of [-53,34])for(const z of [-35,35])f('box',x,117,z,6,96,6,ink);
    f('box',-10,167,0,106,9,90,ochre);f('ball',-48,177,25,9,12,9,red);
    f('ring',18,106,0,26,26,26,ink,.9,0,0);
    for(const z of [-29,29])f('box',55,109,z,9,211,8,steel);
    f('box',55,205,0,12,7,67,ink);
    for(let i=0;i<5;i++)f('box',-86,50+i*4,0,2,2,49,ink);
  }));
  // Both tines and the load are separately posed below the cab while moving.
  const pallet=moving(at('load',f=>{
    for(const z of [-28,0,28])f('box',0,5,z,74,9,9,cream);
    f('box',0,14,0,81,8,74,ochre);f('box',0,44,0,75,53,69,0xad7951);
    for(const x of [-17,17])f('box',x,72,0,7,3,70,cream);
    for(const x of [-17,17])f('box',x,44,35,7,54,2,cream);
  }));
  // Associate the tines with the same physical forklift as its chassis.
  const forks=moving(model(parent,'harbor-forks',p.truck,f=>{
    for(const z of [-23,23]){f('box',100,4,z,94,7,9,ink);f('box',58,22,z,7,43,9,ink);}
  }));
  for(const [key,n] of [['bay',3],['wrongBay',1]])at(key,f=>{
    for(const x of [-51,51])f('box',x,1,0,5,2,98,cream);
    for(const z of [-47,47])f('box',0,1,z,102,2,4,cream);
    f('box',58,55,-57,7,110,7,steel);f('box',58,102,-57,45,40,5,blue);
    digit(f,n,58,102,-53,7,cream);
  });
  at('punch',f=>{
    f('box',0,26,-10,58,52,31,green);f('box',0,17,7,35,5,4,ink);
    f('tube',0,53,-8,36,6,36,cream,Math.PI/2);f('box',0,57,-3,3,10,4,ink);
    f('ball',16,75,-7,9,9,9,ochre);
  });
  const lamp=moving(model(parent,'harbor-green-lamp',p.punch,f=>{
    f('ball',16,75,-7,12,12,12,0x86fb7b);
  }));
  at('warehouse',f=>{
    f('box',0,150,47,383,236,5,0x728583);
    for(let x=-186;x<=186;x+=17)f('box',x,150,51,3,234,3,steel);
    f('box',-68,80,55,157,151,5,ink);
    for(let y=12;y<=146;y+=12)f('box',-68,y,59,148,7,3,0x687575);
    f('box',87,182,57,78,78,6,cream);digit(f,8,87,182,63,14,ink);
    for(let i=0;i<4;i++)f('box',-128+i*55,246,55,37,23,4,0xbacac3);
  });
  at('cargoStack',f=>{
    for(const z of [-122,122])for(let x=-148;x<150;x+=16)f('box',x,88,z,4,165,4,0xa46553);
    for(const y of [5,82,174])f('box',0,y,123,314,5,5,ink);
    for(const x of [-152,0,152])f('box',x,87,124,5,169,5,ink);
  });
  at('ship',f=>{
    f('box',0,38,-91,530,76,99,ink);f('box',0,82,-92,528,10,101,red);
    f('box',-161,108,-90,126,48,84,cream);f('box',-148,149,-90,99,36,70,cream);
    for(let x=-188;x<-93;x+=18)f('box',x,151,-53,13,12,3,blue);
    f('tube',-168,183,-87,26,52,26,ink);f('tube',-168,197,-87,27,8,27,red);
    for(const x of [-33,52,138])f('box',x,99,-88,74,26,62,blue);
  });
  at('gantry',f=>{
    for(const x of [-85,85]){f('box',x,121,0,14,242,15,ochre);f('box',x,8,0,66,16,43,ink);}
    f('box',0,249,0,317,18,25,ochre);f('box',105,171,0,3,142,3,ink);
    f('box',105,100,0,48,6,7,cream);f('box',-94,223,0,50,45,30,blue);
  });
  const baseX=p.truck.x-1250,baseZ=p.truck.z-365;
  return run=>{
    const h=run.harbor;
    if(!h)return;
    truck.position.x=forks.position.x=baseX+h.x;
    truck.position.z=forks.position.z=baseZ+h.z;
    forks.position.y=-p.truck.y+(h.loaded?33:0);
    pallet.position.set(h.delivered?p.bay.x:h.loaded?truck.position.x+forkOffset:p.load.x,
      -p.load.y+(h.loaded?39:0),h.delivered?p.bay.z:h.loaded?truck.position.z:p.load.z);
    for(const [key,mesh] of Object.entries(deck))mesh.position.y=-p[key].y-(h.pedal===key?3:0);
    lamp.visible=h.delivered && h.bell;
  };
}

export const shenmue={layout,createRun,buildScene,props,cameras:['roster','console']};
