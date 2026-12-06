import {courseDepthSlice} from './course-depth.js';

// Arena coordinates are authored in world pixels. Equipment belongs to the
// character who reached it, independently of the verified Glob set on a map.
const units=['lost-heartway','dupeland','open-maze','right-over'];
const weapons=Object.freeze({
  standard:{name:'Gun',barrel:{forward:0,height:16,side:0},speed:8,range:240,interval:20,spread:[0],auto:false},
  shotgun:{name:'Shotgun Nozzle',barrel:{forward:5,height:18,side:0},speed:7,range:108,interval:32,spread:[-2,0,2],auto:false},
  sniper:{name:'Sniper Scope',barrel:{forward:9,height:23,side:0},speed:14,range:630,interval:38,spread:[0],auto:false},
  minigun:{name:'Minigun',barrel:{forward:6,height:14,side:2},speed:8,range:245,interval:7,spread:[0],auto:true},
  smg:{name:'SMG Nozzle',barrel:{forward:4,height:17,side:1},speed:9,range:165,interval:10,spread:[0],auto:true},
  combat:{name:'Combat Shotgun Nozzle',barrel:{forward:7,height:19,side:1},speed:8,range:150,interval:22,spread:[-2,-1,0,1,2],auto:false}
});
function barrelOffset(weapon,facing){
  const {forward,height,side}=weapon.barrel,sign=facing<0?-1:1;
  return {x:sign*forward,height,z:sign*side};
}
const finds=Object.freeze({
  'good-luck-empire':'standard','almond-cliff':'shotgun','carton-expeller':'sniper',
  infiltration:'minigun','admittance-center':'smg','lost-callway':'combat'
});
const unique=(list,allowed)=>[...new Set(Array.isArray(list)?list.filter(id=>allowed.includes(id)):[])];
const characters=['gravy','tangy','spicy','dicey','janky'];
const sites=new WeakMap();

// Compare the swept segment against the top and underside in integer units.
// Clipping the horizontal interval first also handles narrow and graded shelves.
function shotHitsShelf(s,[left,top,width,endTop=top]) {
  const step=Math.abs(s.dx),direction=Math.sign(s.dx);
  const t0=(left-s.x)*direction,t1=(left+width-s.x)*direction;
  const lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(step,Math.max(t0,t1));
  if(lo>hi)return false;
  const dy=endTop-top;
  const height=t=>((s.y-top)*step+s.dy*t)*width-((s.x-left)+direction*t)*dy*step;
  const a=height(lo),b=height(hi);
  return Math.min(a,b)<=12*step*width && Math.max(a,b)>=0;
}

function loadout(data) {
  const gun=data?.gun===true;
  const modes=gun?unique(['standard',...(Array.isArray(data.modes)?data.modes:[])],Object.keys(weapons)):[];
  const acquired=gun?unique(data.units,units):[];
  return {gun,magnetShield:data?.magnetShield===true,units:acquired,modes,mode:modes.includes(data?.mode)?data.mode:'standard',
    ammo:acquired.length && Number.isSafeInteger(data?.ammo)?Math.max(0,data.ammo):0};
}

export function equipmentSite(map) {
  if(map?.campaign!=='Subgame Zero')return null;
  if(sites.has(map))return sites.get(map);
  if(map.magnetShield){
    const [x,y]=map.magnetShield;
    const site={key:'magnetShield',id:map.id,kind:'shield',name:'Magnet Shield',x,y};
    sites.set(map,site);return site;
  }
  const key=units.includes(map.id)?'unit':finds[map.id];
  if(!key)return null;
  // In the Empire this item sits at the bottom of the hollow. Other finds
  // occupy the middle of a landing, with room for the player on either side.
  const ledges=map.platforms;
  const ledge=key==='standard'?ledges.reduce((a,b)=>b[1]>a[1]?b:a):ledges[Math.floor(ledges.length/2)];
  const site={key,id:map.id,kind:key==='unit'?'unit':'gun',name:key==='unit'?'Gun Power Unit':weapons[key].name,
    x:ledge[0]+Math.round(ledge[2]*.70),y:ledge[1]};
  sites.set(map,site);return site;
}

export function createStoryEquipment() {
  let files={},shots=[],nextShot=0,sequence=0;
  function get(id){return files[id]??=(loadout());}
  function restore(data){
    files=Object.fromEntries(characters.filter(id=>data?.[id]).map(id=>[id,loadout(data[id])]));
  }
  function item(map,gear){
    const p=equipmentSite(map);
    if(!p)return null;
    if(p.key==='magnetShield')return gear.magnetShield?null:p;
    if(p.key==='standard')return gear.gun?null:p;
    if(!gear.gun)return null;
    return (p.key==='unit'?gear.units.includes(p.id):gear.modes.includes(p.key))?null:p;
  }
  return {
    restore,
    hasMagnet(id){return get(id).magnetShield;},
    save:()=>Object.fromEntries(Object.entries(files).map(([id,g])=>[id,{...g,units:[...g.units],modes:[...g.modes]}])),
    enter(){shots=[];nextShot=0;},
    view(map,id,facing=1){
      if(map.campaign!=='Subgame Zero')return null;
      const gear=get(id);
      return {gun:gear.gun,magnetShield:gear.magnetShield,ammo:gear.ammo,units:gear.units.length,mode:weapons[gear.mode].name,
        barrel:gear.gun?barrelOffset(weapons[gear.mode],facing):null,modeCount:gear.modes.length,item:item(map,gear),shots};
    },
    tick(map,id,x,y,facing,tick,input,globCount,z=0){
      const gear=get(id);
      let changed=false,notice='';
      const p=item(map,gear);
      if(p && Math.abs(x-p.x)<=18 && Math.abs(y-p.y)<=20 && Math.abs(z)<=20){
        if(p.key==='magnetShield')gear.magnetShield=true;
        else if(p.key==='unit')gear.units.push(p.id);
        else {gear.gun=true;gear.mode=p.key;gear.modes.push(p.key);}
        notice=p.name+' acquired';changed=true;
      }
      if(globCount && gear.units.length){
        gear.ammo=Math.min(Number.MAX_SAFE_INTEGER,gear.ammo+globCount*gear.units.length);
        changed=true;
      }
      if(input.switchMode && gear.modes.length>1){
        gear.mode=gear.modes[(gear.modes.indexOf(gear.mode)+1)%gear.modes.length];
        changed=true;
      }
      const weapon=weapons[gear.mode];
      if(gear.gun && (input.shoot || weapon.auto && input.shootHeld) && tick>=nextShot && gear.ammo>0){
        gear.ammo--;changed=true;nextShot=tick+weapon.interval;
        const barrel=barrelOffset(weapon,facing);
        for(const dy of weapon.spread)shots.push({id:'zero-shot-'+(++sequence),kind:'zeroShot',x:Math.round(x)+barrel.x,y:Math.round(y)-barrel.height,
          z:z+barrel.z,dx:(facing<0?-1:1)*weapon.speed,dy,range:weapon.range});
      }
      if(shots.length)shots=shots.filter(s=>{
        const end=s.x+s.dx,nextY=s.y+s.dy;
        const slice=map.depthCourse?courseDepthSlice(map,s.z,1):map;
        const struck=slice.platforms.some(ledge=>shotHitsShelf(s,ledge)) ||
          slice.slopes?.some(grade=>shotHitsShelf(s,grade));
        s.x=end;s.y=nextY;s.range-=Math.abs(s.dx);
        return !struck && s.range>0;
      });
      return {changed,notice};
    }
  };
}
