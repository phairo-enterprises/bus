// Local units are the same as the Gravy movement component (29 per metre).
// The pressure switch, the slipgate and the arrival balcony are in one room.
const stone=0x6d655b, brick=0x795a48, dark=0x4a454c, bronze=0xb78750;
const teal=0x70d7bd, ember=0xf8a14e, metal=0x817d76;
const upper=232, arrival=188, liftTicks=192, tipTicks=28;

function layout({floor,block,point}) {
  // Two arcades flank a genuine void. An upper loop crosses the lower routes.
  floor('entry',0,96,340,1008,0,stone);
  floor('north-arcade',340,150,1360,202,0,brick);
  floor('south-arcade',340,792,1360,228,0,stone);
  floor('shaft-hall',1700,96,548,1008,0,dark);
  floor('upper-east',1580,436,430,312,upper,brick);
  floor('upper-elbow',1580,102,166,334,upper,stone);
  floor('clerks-walk',452,102,1128,148,upper,brick);
  floor('west-return',412,250,156,442,upper,stone);
  floor('gate-balcony',568,528,1012,164,upper,dark);
  floor('receipt-shelf',10,480,235,210,arrival,metal);

  for (const [name,z0,z1] of [['north',166,336],['south',808,1004]]) {
    for (const [end,x] of [['west',836],['east',1128]]) {
      block('stone-pier',name+'-'+end+'-outer',x,z0,36,24,0,175,dark);
      block('stone-pier',name+'-'+end+'-inner',x,z1,36,24,0,175,dark);
    }
  }
  block('shaft-guide','north-cage-rail',2134,512,21,21,0,upper+110,metal);
  block('shaft-guide','south-cage-rail',2134,654,21,21,0,upper+110,metal);
  block('clerks-desk','desk',1020,125,126,28,upper,34,bronze);
  block('slipgate-jamb','north-jamb',1140,540,32,24,upper,109,brick);
  block('slipgate-jamb','south-jamb',1140,680,32,24,upper,109,brick);
  point('spawn',110,0,578);
  point('shadowNorth',960,0,251);
  point('shadowSouth',960,0,906);
  point('liftCall',1852,0,582);
  point('lift',2050,0,582);
  point('liftTop',1986,upper,582);
  point('switch',1020,upper,164);
  point('gateFace',1034,upper,610);
  point('slipgate',1140,upper,610);
  point('emerge',207,arrival,583);
  point('portal',60,arrival,583);
}

function near(body,point,radius,height=14) {
  return Math.abs(body.y-point.y)<=height && Math.hypot(body.x-point.x,body.z-point.z)<=radius;
}

function createRun(p) {
  let shadow=false, called=false, riding=0, switched=false, approaching=false;
  function ridePosition(tick) {
    const t=Math.min(1,tick/liftTicks);
    const tip=Math.max(0,(tick-liftTicks)/tipTicks);
    // The final rail section tips the cage through the balcony lip.
    return {x:p.lift.x+(p.liftTop.x-p.lift.x)*tip, z:p.lift.z,
      y:p.lift.y+(p.liftTop.y-p.lift.y)*t};
  }
  function target(stage) {
    if(stage>=2)return p.portal;
    if(stage===1)return !switched?p.switch:approaching?p.slipgate:p.gateFace;
    if(riding)return p.liftTop;
    return called?p.lift:shadow?p.liftCall:p.shadowNorth;
  }
  function advance(stage,from,to) {
    if(stage===0) {
      if(riding) {
        riding++;
        const rideTo=ridePosition(riding);
        if(riding===liftTicks+tipTicks)return {finish:p.liftTop,rideTo,
          notice:'The cage tips onto the balcony. Find the clerk’s brass switch on the opposite wall.'};
        return {rideTo};
      }
      if(!shadow && to.grounded && (near(to,p.shadowNorth,89)||near(to,p.shadowSouth,95))){
        shadow=true;
        return {notice:'Both shadow arcades lead to the shaft. Follow the counterweight to its brass call plate.'};
      }
      if(shadow && !called && to.grounded && near(to,p.liftCall,32)) {
        called=true;
        return {checkpoint:p.liftCall,notice:'The chain catches. Board the iron lift inside the two cage rails.'};
      }
      if(called && to.grounded && near(to,p.lift,29)) {
        riding=1;
        return {rideTo:ridePosition(riding),notice:'The cage rises past the lower arches.'};
      }
      return;
    }
    if(stage!==1 || !to.grounded)return;
    if(!switched && near(to,p.switch,26)) {
      switched=true;
      return {checkpoint:p.switch,notice:'The clerk stamps IN. Reach the striped side of the slipgate on the central balcony.'};
    }
    if(!switched)return;
    if(near(to,p.gateFace,36))approaching=true;
    if(!approaching || from.x>=p.slipgate.x || to.x<p.slipgate.x)return;
    const t=(p.slipgate.x-from.x)/(to.x-from.x);
    const z=from.z+(to.z-from.z)*t, y=from.y+(to.y-from.y)*t;
    if(Math.abs(z-p.slipgate.z)<=49 && Math.abs(y-p.slipgate.y)<=12) {
      return {finish:p.emerge,rideTo:p.emerge,notice:'OUT prints on the far end of the tape. The exit shelf overlooks the entrance where AiAi began.'};
    }
  }
  function reset(stage) {
    // A fall returns the visitor to the most recent earned checkpoint. Keep
    // the call plate and the clerk's switch latched across that recovery.
    if(stage===0)riding=0;
    approaching=false;
  }
  function view(stage) {
    return {quakeLift:stage>0?p.liftTop:ridePosition(riding),quakeCall:called,quakeSwitch:switched};
  }
  return {advance,target,reset,view};
}

function archMesh(form,width) {
  for(const side of [-1,1]){
    form('box',0,78,side*width,22,156,26,dark);
    form('box',0,148,side*(width-11),27,35,36,stone);
    form('box',0,169,side*(width-28),26,24,38,brick);
    form('box',0,181,side*(width-45),26,18,36,stone);
  }
  form('box',0,191,0,28,18,width*.85,bronze);
}

function buildScene(model,parent,p) {
  model(parent,'quake-north-vault',p.shadowNorth,f=>archMesh(f,86));
  model(parent,'quake-south-vault',p.shadowSouth,f=>archMesh(f,98));
  model(parent,'quake-call-plate',p.liftCall,f=>{
    f('box',0,1,0,58,3,58,bronze);
    for(const z of [-12,0,12])f('box',0,3,z,26,2,3,ember);
  });
  const cage=model(parent,'quake-lift-cage',p.lift,f=>{
    f('box',0,-4,0,102,8,108,metal);
    for(const z of [-51,51]){
      f('box',42,34,z,8,69,8,bronze);
      f('box',10,58,z,68,6,6,dark);
    }
    f('box',43,70,0,10,9,112,metal);
  });
  cage.userData.bonusMotion=true;
  const switchLamp=model(parent,'quake-switch',p.switch,f=>{
    f('box',0,1,0,54,3,36,bronze);f('box',0,4,0,24,5,15,teal);
  });
  switchLamp.userData.bonusMotion=true;
  model(parent,'quake-threshold',p.gateFace,f=>{
    for(let i=0;i<4;i++)for(const side of [-1,1])
      f('box',i*14,.8,side*(22-i*4),8,1.5,4,ember,0,side*.48);
  });
  model(parent,'quake-gate-arch',p.slipgate,f=>archMesh(f,69));
  const slip=model(parent,'quake-slip-field',p.slipgate,f=>{
    for(let i=-2;i<=2;i++)f('ring',0,58+i*8,0,48,68,68,teal,0,Math.PI/2,i*.15);
  });
  slip.userData.bonusMotion=true;
  const rune=model(parent,'quake-twin-rune',p.slipgate,f=>{
    f('box',0,40,0,4,24,17,bronze);
    for(const side of [-1,1])f('box',side*3,40,0,2,13,7,ember,0,0,side*.54);
  });
  rune.userData.bonusMotion=true;
  return (run,time)=>{
    const where=run.quakeLift??p.lift;
    cage.position.set(where.x,-where.y,where.z);
    slip.visible=run.quakeSwitch===true;
    slip.rotation.x=time*.32;
    rune.visible=run.quakeSwitch===true && run.stage===1;
    rune.rotation.y=time*.68;
    switchLamp.position.y=-p.switch.y-(run.quakeSwitch?2:0);
  };
}

export const quake = {
  layout,createRun,buildScene,cameras:['liftCall','switch'],
  props:[
    {key:'north-vault',label:'North shadow vault',point:'shadowNorth',plate:'north-arcade',meshes:['quake-north-vault']},
    {key:'south-vault',label:'South shadow vault',point:'shadowSouth',plate:'south-arcade',meshes:['quake-south-vault']},
    {key:'call-plate',label:'Cage call plate',point:'liftCall',plate:'shaft-hall',meshes:['quake-call-plate']},
    {key:'lift-cage',label:'Counterweighted cage',point:'lift',plate:'shaft-hall',meshes:['quake-lift-cage']},
    {key:'clerk-switch',label:'Upper switch',point:'switch',plate:'clerks-walk',meshes:['quake-switch']},
    {key:'marked-face',label:'Directional threshold',point:'gateFace',plate:'gate-balcony',meshes:['quake-threshold']},
    {key:'slipgate',label:'Upper slipgate',point:'slipgate',plate:'gate-balcony',meshes:['quake-gate-arch','quake-slip-field']},
    {group:'pickups',key:'slipgate-rune',label:'Double-ended transit rune',point:'slipgate',plate:'gate-balcony',meshes:['quake-twin-rune']}
  ]
};
