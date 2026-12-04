// Segment-local coordinates in the same forward/right/up frame as the recorded path.
// The road's initial grade and optional vertical curvature are fixed per segment.
// Steering curvature controls horizontal motion. The plate and authority share each integer tick.
export const CAR_MODEL = 'wf.gravy-car.v1';
export const CAR_LIMITS = Object.freeze({
  tickHz:120, forwardMmps:80000, reverseMmps:15000, driveForwardMmps2:4800,
  driveReverseMmps2:2400, brakeMmps2:9600, curvatureMradPerM:220, maxGradePermille:300,
  maxGradeChangePer100m:100
});
const quarter=1570796, half=2*quarter, circle=4*quarter, unit=32768;
const coordinateLimit=2147483647;
const minCoordinateMm=-coordinateLimit-1;
const minCoordinateUm=minCoordinateMm*1000;
const maxCoordinateUm=coordinateLimit*1000;
const turnDivisor=2*CAR_LIMITS.tickHz*1000000;
const travelDivisor=2*CAR_LIMITS.tickHz*unit;
const stationDivisor=2*CAR_LIMITS.tickHz;
const sineQuarter=[
  0,804,1608,2411,3212,4011,4808,5602,6393,7180,7962,8740,9512,10279,11039,11793,
  12540,13279,14010,14733,15447,16151,16846,17531,18205,18868,19520,20160,20788,
  21403,22006,22595,23170,23732,24279,24812,25330,25833,26320,26791,27246,27684,
  28106,28511,28899,29269,29622,29957,30274,30572,30853,31114,31357,31581,31786,
  31972,32138,32286,32413,32522,32610,32679,32729,32758,32768
];
const wrap=angle=>((angle+half)%circle+circle)%circle-half;
const round=(n,d)=>Math.round(n/d)||0;
function sine(angle) {
  const wrapped=wrap(angle),abs=Math.abs(wrapped),scaled=Math.min(abs,half-abs)*64;
  const i=Math.floor(scaled/quarter), remainder=scaled-i*quarter;
  const value=i===64 ? unit : sineQuarter[i]+round(remainder*(sineQuarter[i+1]-sineQuarter[i]),quarter);
  return (wrapped<0 ? -value : value)||0;
}
export function carHeading(yawUrad) {
  return {forward:sine(yawUrad+quarter),right:sine(yawUrad),unit};
}
const integer=(n,min,max)=>Number.isSafeInteger(n) && n>=min && n<=max;
function validateFields(object,fields,label) {
  if (!object || typeof object!=='object' || Array.isArray(object) ||
      Object.keys(object).length!==fields.length) throw new RangeError('Invalid car '+label);
  for (const [key,min,max] of fields)
    if (!Object.hasOwn(object,key) || !integer(object[key],min,max)) throw new RangeError('Invalid car '+label+' '+key);
}
const controls=[['drive',-1000,1000],['brake',0,1000],['steer',-1000,1000]];
const fields=[
  ['xUm',minCoordinateUm,maxCoordinateUm],['yUm',minCoordinateUm,maxCoordinateUm],
  ['zMm',minCoordinateMm,coordinateLimit],['yawUrad',-half,half-1],
  ['speedMilliMmps',-CAR_LIMITS.reverseMmps*1000,CAR_LIMITS.forwardMmps*1000],
  ['yawRemainder',1-turnDivisor,turnDivisor-1],['xRemainder',1-travelDivisor,travelDivisor-1],
  ['yRemainder',1-travelDivisor,travelDivisor-1],['gradePermille',-CAR_LIMITS.maxGradePermille,CAR_LIMITS.maxGradePermille],
  ['zRemainder',1-turnDivisor,turnDivisor-1]
];
const curvedRoadFields=[...fields,
  ['gradeChangePer100m',-CAR_LIMITS.maxGradeChangePer100m,CAR_LIMITS.maxGradeChangePer100m],
  ['stationUm',minCoordinateUm,maxCoordinateUm],['stationRemainder',1-stationDivisor,stationDivisor-1],
  ['gradeRemainder',-999,999]
];
export function validateCarControl(control) { validateFields(control,controls,'input'); return control; }
export function validateCarState(state) {
  validateFields(state,state?.gradeChangePer100m ? curvedRoadFields : fields,'state');
  return state;
}
export function createCarState({xMm,yMm,zMm,yawMrad,speedMmps=0,gradePermille=0,gradeChangePer100m=0}) {
  if (![xMm,yMm,zMm].every(n=>integer(n,minCoordinateMm,coordinateLimit)) ||
      !integer(yawMrad,-3142,3142) || !integer(speedMmps,-CAR_LIMITS.reverseMmps,CAR_LIMITS.forwardMmps) ||
      !integer(gradePermille,-CAR_LIMITS.maxGradePermille,CAR_LIMITS.maxGradePermille) ||
      !integer(gradeChangePer100m,-CAR_LIMITS.maxGradeChangePer100m,CAR_LIMITS.maxGradeChangePer100m))
    throw new RangeError('Invalid car initial pose');
  return {xUm:xMm*1000||0,yUm:yMm*1000||0,zMm:zMm||0,yawUrad:wrap(yawMrad*1000),speedMilliMmps:speedMmps*1000||0,
    yawRemainder:0,xRemainder:0,yRemainder:0,gradePermille:gradePermille||0,zRemainder:0,
    ...(gradeChangePer100m ? {gradeChangePer100m,stationUm:0,stationRemainder:0,gradeRemainder:0} : {})};
}
export function carPose(state) {
  return {xMm:round(state.xUm,1000),yMm:round(state.yUm,1000),zMm:state.zMm,
    yawMrad:round(state.yawUrad,1000),speedMmps:round(state.speedMilliMmps,1000)};
}

// Distance is signed horizontal arc length. A forward/reverse pair visits the
// same station and grade. Midpoint integration is exact for a linear grade
// before quantization or grade saturation. Bound the grade at ±300 permille.
function advanceRoad(state,next,speedSum) {
  const stationNumerator=state.stationRemainder+speedSum;
  const station=state.stationUm+Math.trunc(stationNumerator/stationDivisor);
  if (!integer(station,minCoordinateUm,maxCoordinateUm)) throw new RangeError('Car left the road station range');
  const midpointUm=state.stationUm+round(2*state.stationRemainder+speedSum,2*stationDivisor);
  // One ppm equals 0.001 permille. 100 m = 100,000,000 micrometres.
  const limitPpm=CAR_LIMITS.maxGradePermille*1000;
  const gradePpm=Math.max(-limitPpm,Math.min(limitPpm,
    state.gradePermille*1000+round(state.gradeChangePer100m*midpointUm,100000)));
  const rise=state.gradeRemainder+speedSum*gradePpm;
  next.gradeChangePer100m=state.gradeChangePer100m;
  next.stationUm=station;
  next.stationRemainder=stationNumerator%stationDivisor||0;
  next.gradeRemainder=rise%1000||0;
  return Math.trunc(rise/1000);
}
export function stepCar(state,control) {
  validateCarState(state);
  validateCarControl(control);
  const v0=state.speedMilliMmps;
  const traction=control.drive>=0 ? CAR_LIMITS.driveForwardMmps2 : CAR_LIMITS.driveReverseMmps2;
  const v1=control.brake ?
    Math.sign(v0)*Math.max(0,Math.abs(v0)-control.brake*(CAR_LIMITS.brakeMmps2/CAR_LIMITS.tickHz)) :
    Math.max(-CAR_LIMITS.reverseMmps*1000,Math.min(CAR_LIMITS.forwardMmps*1000,
      v0+control.drive*(traction/CAR_LIMITS.tickHz)));
  // All integer products, including bounded station times road curvature, are below 2^48.
  const turn=state.yawRemainder+(v0+v1)*control.steer*CAR_LIMITS.curvatureMradPerM;
  const dyaw=Math.trunc(turn/turnDivisor);
  const heading=carHeading(state.yawUrad+round(dyaw,2));
  const x=state.xRemainder+(v0+v1)*heading.forward;
  const y=state.yRemainder+(v0+v1)*heading.right;
  const next={xUm:state.xUm+Math.trunc(x/travelDivisor),yUm:state.yUm+Math.trunc(y/travelDivisor),
    zMm:state.zMm,yawUrad:wrap(state.yawUrad+dyaw),speedMilliMmps:v1||0,
    yawRemainder:turn%turnDivisor||0,xRemainder:x%travelDivisor||0,yRemainder:y%travelDivisor||0,
    gradePermille:state.gradePermille,zRemainder:0};
  const rise=state.gradeChangePer100m ? advanceRoad(state,next,v0+v1) : (v0+v1)*state.gradePermille;
  const z=state.zRemainder+rise;
  next.zMm+=Math.trunc(z/turnDivisor);
  next.zRemainder=z%turnDivisor||0;
  // Reject coordinate overflow before exposing the next state.
  if (!integer(next.xUm,minCoordinateUm,maxCoordinateUm) || !integer(next.yUm,minCoordinateUm,maxCoordinateUm) ||
      !integer(next.zMm,minCoordinateMm,coordinateLimit))
    throw new RangeError('Car left the segment coordinate range');
  return next;
}
