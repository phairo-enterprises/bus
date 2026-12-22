import {PLATE_DEVICES} from './plate-devices.js';
import {BASIS_SCALE} from './plate-units.js';
import {court,sharedGameStart,deviceSolid} from './arcade-court.js?v=void-20261202-1';
import {worldSpace} from './world-landmarks.js?v=void-20261202-1';

const hubId = 'backup-strats';
const cabinetSolids=PLATE_DEVICES.flatMap(device=>{
  const shell=deviceSolid(device);
  if(device.form==='cockpit')return [shell,{x:device.x,z:device.z+62,halfWidth:18,halfDepth:5,top:device.y-39}];
  if(device.form==='propeller')return [shell,...[-31,31].map(dx=>({x:device.x+57+dx,
    z:device.z-13,halfWidth:3,halfDepth:3,top:device.y-206}))];
  return [shell];
});
function courtyard(layout, gravityEnabled) {
  const space=layout?.space ?? worldSpace;
  const minX=space.minX ?? 0;
  return {
    id:hubId, name:'Backup Strats', campaign:'World’s Fastest',
    description:'The Backup Strats arcade on the tectonic plate.',
    platforms:space.plates?.map(plate=>[plate.minX,plate.floor,plate.maxX-plate.minX]) ??
      [[minX,court.floor,space.width-minX]], spawn:[sharedGameStart.x,sharedGameStart.y], exit:null, next:null,
    worldLayout:layout, devices:layout?.workshopDevices?.length ? [...PLATE_DEVICES,...layout.workshopDevices] : PLATE_DEVICES, space:{...space,gravityFluid:gravityEnabled ? {bottom:court.floor,traction:BASIS_SCALE} : null,spawnZ:sharedGameStart.z,solids:[...cabinetSolids,...space.solids]}
  };
}
export {courtyard as createCourtyardMap};
