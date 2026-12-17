import assert from 'node:assert/strict';

// Registered R11, Block 1. Early Dash reaches the pickups before the live
// rivals. The later line remains a contested route in jungle-world-phase.
export const competitive=[['ds',40],['as',820],['s',276],['as',888],['ah',1],
  ['a',173],['as',111],['a',44],['s',985],['ds',183],['s',1127],['as',117],['a',553],['as',268],['s',834]];

export function startRace(game,mapId,storyFile){
  game.start({mode:'play',storyFile});
  assert.equal(game.getMovementSource(),'gravy');
  if(mapId)assert.ok(game.enterMap(mapId));
  return game.getState();
}

// Gravy Guy on the side courses. Each [run, flight, coast] uses one Jump edge.
export const cliffHops=[[198,99,27],[203,97,27],[177,99,27],[193,98,27],[194,100,27],[187,98,27],[180,99,27],[196,98,27],[159,99,27]];
export const peaksHops=[[166,98,27],[169,98,27],[137,100,27],[120,99,27],[187,98,27],[156,99,27],[160,98,27],[142,98,27],[132,99,27]];
export const peaksWalk=146;
export const peaksSteps=peaksHops.map(([run,flight,coast])=>
  [['d',run],['dj',1],['d',flight-1],['',coast]]);
// The faster test uses both earned dashes. The walk needs neither.
export const dashStory={abilities:{groundDash:true,airDash:true}};
export const peaksFast=[["djh",1],["d",35],["dh",1],["d",28],["djh",1],["d",53],["dh",1],["d",1],["djh",1],["d",35],["dh",1],["d",40],["djh",1],["d",35],["dh",1],["d",34],["djh",1],["d",35],["dh",1],["d",28],["dj",1],["d",35],["dh",1],["d",37]];
