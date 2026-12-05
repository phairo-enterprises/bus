import {join,R,room,S,step as combatStep,validInput} from './combat.js';

// Damage and clip capacity come from Super Jump Revive, Sheet1 rows 7 and 19.
// The lane spacing, travel speed, cadence and target reset are practice settings.
export const equipmentStations=[
  {name:'Light pistol',damage:8,clip:9,x:130,z:100,targetX:310,target:'2'},
  {name:'Heavy sniper',damage:99,clip:4,x:130,z:165,targetX:310,target:'3'}
];
export function stationAt(body) {
  return equipmentStations.find(({x,z}) => (x*S-body.x)**2+(z*S-body.y)**2 <= (23*S)**2);
}

export function createEquipmentPractice() {
  const state=Object.assign(room(),{phase:'playing',equipment:{index:null,ammo:0,lastHit:null}});
  const kit=state.equipment;
  join(state,'1');
  for(const station of equipmentStations) {
    join(state,station.target);
    const target=state.players[station.target];
    Object.assign(target,{x:station.targetX*S,y:station.z*S,hitTick:null});
  }
  const rules={
    mayFire(){if(!kit.ammo)return false;kit.ammo--;return true;},
    shotDamage(){return equipmentStations[kit.index].damage;}
  };
  function step({x=0,y=0,dx=0,dy=0,fire=0,grab=0}={}) {
    const actor=state.players['1'];
    const command={seq:state.tick+1,x,y,dx,dy,fire,grab};
    const valid=validInput(command,true);
    if(valid && grab) {
      const station=stationAt(actor);
      if(station){kit.index=equipmentStations.indexOf(station);kit.ammo=station.clip;}
    }
    combatStep(state,valid?{'1':command}:{},rules);
    for(const hit of state.events) {
      const target=state.players[hit.to];
      target.hitTick=state.tick;
      kit.lastHit={id:hit.to,hp:hit.hp};
    }
    for(const {target:id} of equipmentStations) {
      const target=state.players[id];
      if(target.hitTick===null)continue;
      const elapsed=state.tick-target.hitTick;
      if(target.hp===0 && elapsed>=30 && (actor.x-target.x)**2+(actor.y-target.y)**2>=(2*R)**2)target.hp=100;
      else if(target.hp>0 && elapsed>0 && elapsed%3===0)target.hp++;
      if(target.hp>=100)target.hitTick=null;
    }
    return state;
  }
  return {state,step};
}

export function equipmentStatus(state) {
  const {index,ammo,lastHit}=state.equipment;
  const station=stationAt(state.players['1']);
  const held=equipmentStations[index];
  if(!held)return 'Grab the light pistol here or follow the floor to the heavy sniper.';
  const parts=[held.name+' · '+ammo+'/'+held.clip];
  if(lastHit)parts.push('Hit left '+lastHit.hp+' HP · now '+state.players[lastHit.id].hp+' HP');
  if(station)parts.push(station===held?'Grab to refill':'Grab '+station.name);
  else if(!ammo)parts.push('Refill at a marked rack');
  return parts.join(' · ');
}
