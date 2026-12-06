// AiAi's 32-unit body represents a 50 mm toy. A full-size 4.4 m coupe is
// 2,816 units long at that scale. The track wraps around the actual model.
const scale=640;
const car={length:4.4*scale,width:1.75*scale,height:1.38*scale,wheel:.64*scale};
const rubber=0x263239, alloy=0xb8c6c6, red=0xca4847, glass=0x36576d;
const amber=0xf6b941, blue=0x49a6c4, stripe=0xffedc8;

function layout({floor,block,point}){
  floor('entry-mat',0,70,560,640,0,0x535b60);
  floor('jack-ramp',560,108,440,184,0,blue,160);
  floor('tread-bridge',1000,108,360,184,160,0x405965);
  floor('jack-descent',1360,108,390,184,160,blue,-160);
  floor('socket-slalom',560,445,1190,256,0,0x666c73);
  floor('photo-apron',1750,72,485,646,0,0x69656b);
  floor('pit-straight',2235,280,960,180,0,0x626e77);
  floor('bumper-turn',3195,138,242,2575,0,0x455765);
  floor('full-size-car-bay',220,727,2944,1705,0,0x7b827f);
  floor('rear-straight',2010,2440,1185,273,0,0x535c66);
  floor('brake-approach',1820,2440,190,273,0,amber);
  floor('brake-pad',1640,2440,180,273,0,0xad7656);
  floor('runoff',616,2440,1024,273,0,0x48535a);

  point('spawn',76,0,387);
  point('fork',490,0,389);
  point('blueMouth',523,0,202);
  point('goldMouth',523,0,511);
  point('jackEye',692,48,202);
  point('treadEye',1182,160,203);
  point('socketOne',694,0,511);
  point('socketTwo',1104,0,636);
  point('socketThree',1482,0,516);
  point('blueMerge',1810,0,203);
  point('goldMerge',1810,0,516);
  point('photoEye',2084,0,378);
  point('bumperBend',3322,0,377);
  point('noseEye',3315,0,1430);
  point('backBend',3315,0,2576);
  point('rearEye',2340,0,2580);
  point('brakeEntry',1940,0,2571);
  point('brakeBox',1730,0,2571);
  point('portal',933,0,2571);

  // The body and four tires stand on their own supports. The wide outside
  // lane takes the racer close to the bumper without running inside the car.
  block('coupe','coupe-shell',1700,1582,car.length,car.width-110,172,car.height-172,red);
  for(const axle of [-1,1])for(const side of [-1,1]){
    block('road-wheel','wheel-'+axle+'-'+side,1700+axle*875,1582+side*482,car.wheel,132,0,car.wheel,rubber);
  }
  block('tyre-jig','tyre-gauge',1178,263,183,34,160,134,blue);

  function pins(label,x,z,gap,elevation,color){
    for(const side of [-1,1])block('licence-pin',label+'-'+side,x,z+side*gap,15,15,elevation,32,color);
  }
  pins('upper-eye',692,202,49,48,blue);
  pins('tyre-eye',1182,203,44,160,blue);
  pins('socket-one',694,511,44,0,amber);
  pins('socket-two',1104,636,43,0,amber);
  pins('socket-three',1482,516,44,0,amber);
  pins('photocell',2084,378,70,0,stripe);
  block('blue-arrow','blue-turn',491,151,58,19,0,62,blue);
  block('gold-arrow','gold-turn',491,570,58,19,0,62,amber);
  block('south-arrow','bumper-direction',3368,337,79,19,0,72,stripe);
  block('west-arrow','back-direction',3387,2634,79,19,0,72,stripe);
  // A vernier caliper beside the pad shows the size of the stopping target.
  // Its jaws and the engraved graduation marks are drawn on this one fixture.
  block('vernier','mechanic-caliper',1730,2496,281,25,0,26,alloy);
  block('licence-pin','brake-exit',1628,2633,15,15,0,35,red);
  block('licence-pin','brake-entry',1829,2633,15,15,0,35,stripe);
}

function drawSolid(solid,form){
  const width=2*solid.halfWidth,depth=2*solid.halfDepth,h=solid.base-solid.top;
  if(solid.role==='road-wheel'){
    form('tube',0,h/2,0,width,depth,h,rubber,Math.PI/2);
    for(const side of [-1,1]){
      form('tube',0,h/2,side*depth*.51,width*.59,depth*.06,h*.59,alloy,Math.PI/2);
      form('tube',0,h/2,side*depth*.55,width*.27,depth*.045,h*.27,0x3b4857,Math.PI/2);
      for(let k=0;k<5;k++){
        const angle=k*2*Math.PI/5;
        form('ball',Math.sin(angle)*h*.095,h/2+Math.cos(angle)*h*.095,side*depth*.59,h*.055,h*.055,5,alloy);
      }
    }
    return true;
  }
  if(solid.role==='coupe'){
    form('box',0,h*.17,0,width,h*.32,depth,red);
    form('box',-width*.07,h*.40,0,width*.85,h*.15,depth*.96,red);
    form('box',-width*.09,h*.70,0,width*.38,h*.46,depth*.81,glass);
    form('box',-width*.09,h*.96,0,width*.36,h*.08,depth*.83,red);
    form('box',width*.20,h*.58,0,width*.24,h*.055,depth*.81,glass,0,0,-.43);
    form('box',-width*.35,h*.58,0,width*.15,h*.055,depth*.76,glass,0,0,.52);
    for(const side of [-1,1]){
      form('box',-width*.08,h*.7,side*depth*.416,width*.025,h*.44,7,red);
      form('box',width*.492,h*.27,side*depth*.33,width*.025,h*.15,depth*.22,stripe);
      form('box',-width*.495,h*.27,side*depth*.32,width*.02,h*.15,depth*.22,0xaf2631);
      form('box',width*.045,h*.44,side*depth*.49,width*.045,8,12,alloy);
    }
    form('box',width*.50,h*.11,0,15,h*.14,depth*.55,rubber);
    return true;
  }
  if(solid.role==='licence-pin'){
    form('box',0,2,0,width,4,depth,rubber);
    form('cone',0,h/2,0,width*.88,h,depth*.88,solid.color);
    form('cone',0,h*.54,0,width*.46,h*.33,depth*.46,stripe);
    return true;
  }
  if(solid.role==='tyre-jig'){
    form('box',0,7,0,width,14,depth,blue);
    form('tube',0,h*.5,0,h,depth*.94,h,rubber,Math.PI/2);
    form('tube',0,h*.5,-depth*.51,h*.54,4,h*.54,alloy,Math.PI/2);
    form('box',0,h*.73,-depth*.64,5,h*.42,5,red,0,0,-.27);
    return true;
  }
  if(solid.role==='vernier'){
    form('box',0,h*.43,0,width,h*.56,depth,alloy);
    for(let i=-12;i<=12;i++)form('box',i*10,h*.73,depth*.2,2,1.5,i%5===0?14:7,rubber);
    for(const side of [-1,1])form('box',side*width*.30,h*.48,depth*.24,9,h*.92,depth*.56,rubber);
    return true;
  }
  if(solid.role.endsWith('-arrow')){
    form('box',0,h*.40,0,6,h*.80,6,alloy);
    form('box',0,h*.80,0,width,h*.33,depth,rubber);
    const turn=solid.role==='blue-arrow'?-1:solid.role==='west-arrow'?-1:1;
    for(const face of [-1,1])for(const edge of [-1,1])
      form('box',0,h*.80+edge*4,face*depth*.54,width*.7,4,2,solid.color,0,0,edge*turn*.28);
    return true;
  }
  return false;
}

// Direction and the tangent-axis aperture both matter. Sweeping the segment
// prevents a fast roll from skipping a gate between simulation ticks.
function crosses(from,to,gate,axis,sign,radius){
  const delta=to[axis]-from[axis],offset=gate[axis]-from[axis];
  if(sign*delta<=0 || sign*offset<=0 || sign*offset>sign*delta)return false;
  const t=offset/delta,side=axis==='x'?'z':'x';
  return Math.abs(from[side]+t*(to[side]-from[side])-gate[side])<=radius &&
    Math.abs(from.y+t*(to.y-from.y)-gate.y)<=14;
}

function createRun(p){
  let fork=false,line=null,gate=0,blue=true,aligned=false,merged=false,atBumper=false,nose=false,atBack=false,rear=false,armed=false;
  const path=()=>line==='high'?[p.treadEye]:[p.socketTwo,p.socketThree];
  function target(stage){
    if(stage===0){
      if(!fork)return p.fork;
      if(!line)return aligned?(blue?p.jackEye:p.socketOne):(blue?p.blueMouth:p.goldMouth);
      return path()[gate]??(merged?p.photoEye:line==='high'?p.blueMerge:p.goldMerge);
    }
    if(!atBumper)return p.bumperBend;
    if(!nose)return p.noseEye;
    if(!atBack)return p.backBend;
    if(!rear)return p.rearEye;
    return armed?p.brakeBox:p.brakeEntry;
  }
  function advance(stage,from,to){
    if(stage===0){
      if(!fork && crosses(from,to,p.fork,'x',1,116)){
        fork=true;
        return {checkpoint:p.fork,notice:'Blue climbs the tyre gauge. Gold ducks between three socket gates. Choose a lane.'};
      }
      if(!fork)return;
      if(!line){
        blue=to.z<=p.fork.z+12;
        aligned=blue?Math.abs(to.z-p.jackEye.z)<65:Math.abs(to.z-p.socketOne.z)<62;
        if(crosses(from,to,p.jackEye,'x',1,40))line='high';
        else if(crosses(from,to,p.socketOne,'x',1,34))line='low';
        if(line)return {notice:line==='high'?'Blue licence. Aim between the two posts at the tyre gauge.':'Gold licence. Follow the offset sockets, right then left.'};
        return;
      }
      const next=path()[gate];
      if(next){
        if(crosses(from,to,next,'x',1,35)){
          gate++;
          return {notice:path()[gate]?'One gold socket remains.':'Stay on your lane until it meets the broad photo apron.'};
        }
      }else if(!merged){
        if(to.x>=p.goldMerge.x-52 && Math.abs(to.y-p.photoEye.y)<14){
          merged=true;
          return {notice:'The lanes meet here. Cross the cream photo cell between its two cones.'};
        }
      }else if(crosses(from,to,p.photoEye,'x',1,59))return {finish:p.photoEye};
      return;
    }
    if(!atBumper && Math.abs(to.x-p.bumperBend.x)<83 && Math.abs(to.z-p.bumperBend.z)<78){
      atBumper=true;
      return {notice:'Turn right at the bumper chevrons. The length of the bumper is the next straight.'};
    }
    if(atBumper && !nose && crosses(from,to,p.noseEye,'z',1,90)){
      nose=true;
      return {checkpoint:p.noseEye,notice:'Clear of the bumper. Turn around the car and take the back straight west.'};
    }
    if(nose && !atBack && Math.abs(to.x-p.backBend.x)<86 && Math.abs(to.z-p.backBend.z)<83){
      atBack=true;
      return {notice:'Turn right behind the car. Follow the rear axle toward the yellow braking strip.'};
    }
    if(atBack && !rear && crosses(from,to,p.rearEye,'x',-1,110)){
      rear=true;
      return {checkpoint:p.rearEye,notice:'Enter the yellow strip heading west. Brake inside the copper box by the caliper.'};
    }
    if(!rear)return;
    if(!armed && crosses(from,to,p.brakeEntry,'x',-1,90)){
      armed=true;
      return {notice:'Both edges of the ball must fit between the jaws. Ease off inside the box.'};
    }
    if(!armed)return;
    const moving=Math.hypot(to.x-from.x,to.z-from.z);
    if(to.grounded && Math.abs(to.y-p.brakeBox.y)<=3 &&
      Math.abs(to.x-p.brakeBox.x)<=66 && Math.abs(to.z-p.brakeBox.z)<=46 && moving<.36)
      return {finish:p.brakeBox};
    if(to.x<p.brakeBox.x-93){
      armed=false;
      return {notice:'Overshot the caliper. Roll back past the yellow strip and try the brake box again.'};
    }
  }
  function reset(stage){
    if(stage===0){line=null;gate=0;aligned=false;merged=false;}
    if(!nose)atBumper=false;
    if(!rear)atBack=false;
    armed=false;
  }
  return {target,advance,reset,view:()=>({licenceLine:line,brakeArmed:armed})};
}

export const granTurismo={layout,drawSolid,createRun,cameras:['jackEye','brakeBox']};
