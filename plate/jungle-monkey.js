import {PLATE_HZ,PLATE_SCALE} from './plate-movement.js';
import {actorInks} from './actor-inks.js';
import {arcadeColors,arcadeFinish,stageStone} from './arcade-palette.js';

// The manuscript fixes the five-second burst. Stride, climb rate and branch
// dimensions are local blockout tuning. The physical runner still resolves the burst.
function climbMotion(clinging=false,burst=0){
  return {
    copy:()=>climbMotion(clinging,burst),
    get boosted(){return burst>0;},
    step(map,body,input){
      const t=map.jungleTree,s=PLATE_SCALE;
      const nearTrunk=Math.abs(body.x-t.x*s)<=15*s && Math.abs(body.z-t.z*s)<=15*s &&
        body.y>=t.crown*s && body.y<=t.base*s;
      if(input.jumpHeld && nearTrunk && body.y>t.crown*s){
        clinging=true;burst=0;
        body.vx=body.vz=0;
        body.vy=Math.max(-s/2,t.crown*s-body.y);
        body.y+=body.vy;body.grounded=body.y===t.crown*s;
        return true;
      }
      if(clinging){clinging=false;burst=5*PLATE_HZ;}
      else if(burst)burst--;
      return false;
    }
  };
}

export function createJungleMonkey(owned,onUnlock,equipAtStart=false) {
  let phase='meet',equipped=!!owned&&equipAtStart,motion=climbMotion();
  function touched([x,y,z],body,radius){
    return body.grounded && Math.abs(body.y-y*PLATE_SCALE)<=8*PLATE_SCALE &&
      (body.x-x*PLATE_SCALE)**2+(body.z-z*PLATE_SCALE)**2<=(radius*PLATE_SCALE)**2;
  }
  function view(map,body) {
    if(!map.monkey)return null;
    const atMonkey=touched(map.monkey,body,23);
    let prompt='';
    if(owned && atMonkey)prompt=equipped?'Use to unequip Monkey Ball.':'Use to try Monkey Ball.';
    else if(equipped)prompt='Hold Jump against the trunk to climb. Release for a five-second boost.';
    else if(!owned && phase==='climb')prompt='Climb to the crown of the tree.';
    else if(!owned && phase==='return')prompt=atMonkey?'Use to collect Monkey Ball.':'Return to the monkey.';
    else if(!owned && atMonkey)prompt='Use to talk to the monkey.';
    return {canUse:atMonkey && (owned || phase!=='climb'),phase:owned?'owned':phase,equipped,boosted:motion.boosted,prompt};
  }
  return {
    view,
    reset(){phase='meet';equipped=false;motion=climbMotion();},
    use(map,body){
      if(!map.monkey || !touched(map.monkey,body,23))return false;
      if(owned){
        equipped=!equipped;
        // Unequipped steps skip the burst countdown.
        if(!equipped)motion=climbMotion();
      }else if(phase==='return'){owned=true;onUnlock?.();}
      else phase='climb';
      return true;
    },
    contact(map,body){
      const t=map.jungleTree;
      if(map.monkey && !owned && phase==='climb' && touched([t.x,t.crown,t.z],body,23))phase='return';
    },
    // Each speculative path owns its climb and countdown, without unlocks.
    copyMotion(){return equipped?motion.copy():null;},
    step(map,body,input){return Boolean(map.monkey && equipped && motion.step(map,body,input));},
    get equipped(){return equipped;},
    get boosted(){return motion.boosted;}
  };
}

export function addJungleTree(T,stage,own,map){
  const tree=map.jungleTree;
  if(!tree)return;
  const bark=own(new T.MeshStandardMaterial({color:stageStone(0x705640,'canopy'),flatShading:true}));
  const leaves=own(new T.MeshStandardMaterial({color:stageStone(0x72945b,'canopy'),flatShading:true}));
  function piece(shape,material,x,y,z,sx=1,sy=1,sz=1){
    const mesh=new T.Mesh(shape,material);
    mesh.position.set(x,-y,z);mesh.scale.set(sx,sy,sz);
    mesh.userData.staticGround=true;stage.add(mesh);
  }
  const {x,z,base,crown}=tree;
  const barkHeight=base-crown;
  piece(own(new T.CylinderGeometry(5,13,barkHeight,7)),bark,x,(base+crown)/2,z);
  const foliage=own(new T.IcosahedronGeometry(1));
  for(const [dx,dz,y] of [[-32,-8,crown+15],[31,5,crown+20],[4,-28,crown+24]])
    piece(foliage,leaves,x+dx,y,z+dz,27,12,29);
  if(!map.monkey)return;
  const [mx,my,mz]=map.monkey;
  const fur=own(new T.MeshStandardMaterial({color:arcadeFinish(arcadeColors.orange).edge,flatShading:true}));
  const face=own(new T.MeshStandardMaterial({color:actorInks.tag,flatShading:true}));
  const ball=own(new T.SphereGeometry(1,10,7));
  piece(ball,fur,mx,my-11,mz,11,11,11);
  for(const dx of [-10,10])piece(ball,fur,mx+dx,my-16,mz,4,4,4);
  piece(ball,face,mx,my-10,mz+8,7,5,4);
}
