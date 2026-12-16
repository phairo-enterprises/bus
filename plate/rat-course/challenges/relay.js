// Recorded relay inputs for all legs except the anchor. For an exchange
// the previous runner needs the next runner within reach on the landing.
import {anchors,climbs} from './pace-lines.js';
import {controlsAt} from '../field.js';
const lines={
 92:[
  [980,[[938,918,894,-499,1024,-1,-1,-1,0,568,894,-499,1024],[950,932,898,-492,1024,-1,-1,-1,0,582,899,-491,1024],[944,926,887,-512,1024,-1,-1,-1,0,576,886,-513,1024],[959,939,891,-505,1024,-1,-1,-1,0,589,891,-505,1024],[944,925,906,-478,1024,-1,-1,-1,0,575,905,-478,1024],[971,952,895,-498,1024,-1,-1,-1,0,602,895,-497,1024],[965,945,902,-484,1024,-1,-1,-1,0,595,902,-485,1024],[965,947,883,-518,1024,-1,-1,-1,0,597,884,-517,1024],[953,934,879,-525,1024,-1,-1,-1,0,584,879,-526,1024]]],
  [377,[[377,318,1000,220,1024,0,-1,-1,0],[377,318,1000,220,1024,0,-1,-1,0],[377,318,1000,221,1024,0,-1,-1,0],[377,318,1000,221,1024,0,-1,-1,0],[377,318,1000,220,1024,0,-1,-1,0],[377,318,1000,221,1024,0,-1,-1,0],[377,318,1000,220,1024,0,-1,-1,0],[377,318,1000,221,1024,0,-1,-1,0]]],
  [329,[[329,270,859,557,1024,0,-1,-1,0],[329,270,859,558,1024,0,-1,-1,0],[329,270,859,557,1024,0,-1,-1,0],[329,270,859,558,1024,0,-1,-1,0],[329,270,859,557,1024,0,-1,-1,0],[329,270,859,557,1024,0,-1,-1,0],[329,270,859,557,1024,0,-1,-1,0]]],
  [293,[[293,236,-27,1024,1024,0,-1,-1,0],[293,236,-27,1024,1024,0,-1,-1,0],[293,236,-26,1024,1024,0,-1,-1,0],[293,236,-27,1024,1024,0,-1,-1,0],[293,236,-26,1024,1024,0,-1,-1,0],[293,236,-27,1024,1024,0,-1,-1,0]]],
  [308,[[308,250,-593,834,1024,0,-1,-1,0],[308,250,-594,834,1024,0,-1,-1,0],[308,250,-594,834,1024,0,-1,-1,0],[308,250,-593,835,1024,0,-1,-1,0],[308,250,-593,835,1024,0,-1,-1,0]]],
  [290,[[290,232,-1003,208,1024,0,-1,-1,0],[290,232,-1003,208,1024,0,-1,-1,0],[290,232,-1003,208,1024,0,-1,-1,0],[290,232,-1003,207,1024,0,-1,-1,0]]],
  [341,[[338,281,-987,-272,1024,0,-1,-1,0],[341,282,-987,-272,1024,0,-1,-1,0],[338,281,-987,-272,1024,0,-1,-1,0]]],
  [290,[[290,232,-195,-1005,1024,0,-1,-1,0],[290,233,-206,-1003,1024,0,-1,-1,0]]],
  [1169,[[1169,1150,595,-833,1024,-1,-1,-1,0,800,595,-833,1024]]]
 ],
 96:[
  [494,[[491,433,1024,0,1024,0,-1,-1,0],[494,437,1024,0,1024,0,-1,-1,0],[491,433,1024,8,1024,0,-1,-1,0]]],
  [581,[[581,524,2,1024,1024,0,-1,-1,0],[581,524,1,1024,1024,0,-1,-1,0]]],
  [605,[[605,548,1024,2,1024,0,-1,-1,0]]]
 ]
};
// The next team drives from its own numbered starts to the same approach.
// Moves are made one grid spacing at a time, with a real stop at each bend.
function join(from,to){
 const route=[];
 for(const k of ['x','z']){
  const d=(to[k]-from[k])/34;
  if(!Number.isInteger(d))throw Error('Off-grid relay start');
  const axis=1024*Math.sign(d);
  for(let j=0;j<Math.abs(d);j++)route.push([120,48,k==='x'?axis:0,k==='z'?axis:0,480,-1,-1,-1,0]);
 }
 return route;
}
function press(inputs,r,step,t){
 if(r.phase==='running'&&step&&t>=0&&t<step[0])inputs.set(r.owner,controlsAt(step,t));
 else inputs.delete(r.owner);
}
function climb(inputs,r,path,t){
 for(const step of path){
  if(t<step[0]){press(inputs,r,step,t);return;}
  t-=step[0];
 }
 inputs.delete(r.owner);
}
function teamPilot(heat,driver,team,roster,race){
 const n=heat.level,size=heat.objectives.plan.relaySize,relay=heat.objectives.field.relay;
 const crew=[],entries=[];
 for(let seat=1;seat<=size;seat++){
  const number=team*size+seat;
  if(number===driver.number)break;
  const r=heat.enroll({number,owner:(team?'Away ':'Leg ')+seat});
  if(!r)throw Error('Missing relay entry '+number);
  crew.push(r);roster.push(r);
  entries.push(join(r.seat,heat.rules.seats[seat-1]));
 }
 const delay=120*Math.max(...entries.map(v=>v.length));
 const anchor=anchors[n],steps=lines[n];
 let approach=0,leg=0,t=0;
 return function drive(inputs){
  if(approach<delay){
   for(const [i,r]of crew.entries())press(inputs,r,entries[i][Math.floor(approach/120)],approach%120);
   approach++;return;
  }
  // The baton really has to pass. No member sets the next turn by time.
  const span=leg<steps.length?steps[leg][0]:anchor[leg]?.[0];
  if(t>=span&&(relay.turns.get(team)??0)>leg){leg++;t=0;}
  if(leg===size){
   for(const [i,r]of crew.entries()){
    if(n!==92||relay.advancing!==team){inputs.delete(r.owner);continue;}
    // The straight climb remains accessible in single-crew practice.
    // In the match, three runners try the four tight jumps up the shaft.
    const shaft=race&&i%3===2;
    climb(inputs,r,shaft?climbs.shaft:climbs.final,t-12*(size-i-1));
   }
   t++;return;
  }
  for(const [i,r]of crew.entries()){
   // On Molten Prison keep the runners together for the individual
   // climb. The four-person race ends at the last exchange.
   const group=steps[leg]?.[1];
   const row=i===size-1||leg>=steps.length?anchor[leg]:group[Math.max(0,i-leg)];
   if(n===96&&i<leg)inputs.delete(r.owner);
   else press(inputs,r,row,t);
  }
  t++;
 };
}
export function relayField(heat,driver,race=false){
 if(!lines[heat.level]||driver.number!==heat.objectives.plan.relaySize)return null;
 const roster=[],home=teamPilot(heat,driver,0,roster,race);
 const away=race?teamPilot(heat,driver,1,roster,race):null;
 return {roster,fill(inputs){home(inputs);away?.(inputs);}};
}
