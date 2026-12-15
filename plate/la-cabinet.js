// MAX LA 4dbef66b0da4, north station. Registration is local to the explicit visit.
// No geodetic fix is available in a relative wf.comma.live.v1 observation.
import {stationApproach} from './arcade-district.js';
import {arcadeColors} from './arcade-palette.js';
import {standingOn} from './survey-support.js';
import {BASIS_SCALE} from './plate-movement.js?v=void-20261202-1';
import {besideCar} from './driving-avatars.js';
import {drawLAPreview} from './la-map.js';
export {createLAPath,mountLAStart} from './la-placement.js';

export const LA_CABINET=Object.freeze({
  id:'la-cabinet',slot:null,name:'Los Angeles',title:'Los Angeles',kind:'cabinet',
  availability:'playable',category:'Arcade',badge:'LA',bank:'north',x:260,y:430,z:-120,
  normalX:0,normalZ:1,yaw:0,color:arcadeColors.purple,drawLAPreview
});

export function enterLACabinet(game,{recorded=false,connectScreen}={}) {
  const state=game.getState(),map=state.map,d=game.driving;
  if((!recorded && !d.available) || d.mounted || state.mapId!=='backup-strats' || !map.worldFoundation ||
     map.waitRoom || state.arcadeRide || state.courseLoading || state.terrainLoading)return null;
  const station=connectScreen?{...LA_CABINET,connectScreen}:LA_CABINET,approach=stationApproach(station);
  const landing=standingOn(map.space,approach.x,approach.z,'s9-basin-03-001');
  if(!landing || landing[1]!==station.y)return null;
  const player={...approach,y:landing[1],lookX:0,lookZ:-BASIS_SCALE,lookPitch:0,lookRoll:0};
  const adjacent=!recorded && besideCar(map,player);
  if((!recorded && !adjacent) || !game.placeActor(player,{arrival:true,destination:true}))return null;
  if(adjacent)d.locate(adjacent);
  // Travel uses the actual terrain and avatar. The enlarged LA cabinet is
  // private to the visitor and never adds a network actor, pin or saved plate.
  const arrival=game.getState().arrival;
  let source,view,roster,devices;
  return {
    id:station.id,arrival,
    // A replay may already own the screen. Reuse the same supported vehicle
    // position without placing the resident or entering a second time.
    locateCar(){
      const now=game.getState();
      if(!d.available || d.mounted || now.map!==map || now.map.waitRoom)return false;
      const spot=besideCar(map,player);
      return Boolean(spot && d.locate(spot));
    },
    display(s,withReplay=false){
      if(s.mapId!=='backup-strats' || s.map.waitRoom || (!withReplay && !s.drivingBodies?.camera))return s;
      if(source!==s.map){
        source=s.map;
        view={...source,id:station.id,name:station.name,laCabinet:station};
      }
      if(roster!==s.devices){
        roster=s.devices;
        devices=roster.concat(station);
      }
      return {...s,map:view,mapId:station.id,devices,selectedDevice:station,selectedDeviceId:station.id,nearDeviceId:station.id};
    }
  };
}
