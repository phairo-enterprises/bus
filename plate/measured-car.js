import {cockpitBody} from './arcade-district.js';
import {arcadeColors,courtyardFinish} from './arcade-palette.js';

// Both renderers reuse the open cockpit, with the existing seat over the
// measurement point. No pilot, rotor, predicted motion or control bindings.
export function createMeasuredCar(T,own){
  const finish=courtyardFinish(arcadeColors.cyan),body=new T.Group();
  body.userData.enamelAccent=arcadeColors.cyan;
  const cabin=cockpitBody(T,own,null,finish);
  cabin.position.z=-51;
  body.add(cabin);
  const tire=own(new T.CylinderGeometry(8,8,6,12)),rubber=own(new T.MeshBasicMaterial({color:finish.dark}));
  for(const side of [-1,1])for(const axle of [-35,9]){
    const wheel=new T.Mesh(tire,rubber);
    wheel.rotation.z=Math.PI/2;
    wheel.position.set(side*(axle<0?16:23),8,axle);
    body.add(wheel);
  }
  return body;
}

// Canvas travelers bypass the static terrain index. Register the same
// moving model in the survey's bounded-body list, never as an observer.
export function measuredCarSurvey(T,body,surveyPass){
  const bounds=new T.Box3().setFromObject(body),center=bounds.getCenter(new T.Vector3());
  const radius=bounds.getSize(new T.Vector3()).length()/2;
  return {object:body,key:'local-comma-car',color:body.userData.enamelAccent,bounds,center,radius,surveyPass};
}

export function placeMeasuredCar(body,car){
  body.position.set(car.x,-car.y,car.z);
  body.rotation.y=car.vehicle.heading;
  body.updateMatrixWorld(true);
}
