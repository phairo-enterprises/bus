import {stageGround} from './stage-ground.js';

// Super Jump Ball specifies the grave, dial, ascent and return dive. The clue,
// timings and interlock are a proposed puzzle on the existing twelve markers.
export function clockPassage(world){
 const stage=stageGround(world,15),{b,box,show,place}=stage;
 const door=box('clock-shutter',1334,3150,0,88,920,1180,'copper');
 const hand=box('hour-hand',1274,2760,0,30,46,480,'sun',{mask:true});
 const marker=box('hour-tip',1250,2880,0,35,94,94,'cream',{mask:true});
 // Thin false ground spans the real unsupported lip. This face has no
 // collision, so a dive continues to the catacomb floor below.
 box('masked-grave',-3058,0,1080,440,390,11,'stone',{mask:true});
 let clue,answer,open=false;
 function begin(seed){
  const start=[12,3,6,9][seed%4],turns=2+Math.floor(seed/4)%7;
  const direction=seed&64?1:-1;
  answer=(start+direction*turns+11)%12+1;
  clue={start,turns,direction,question:'At '+start+'. Count '+turns+' hours '+(direction>0?'forward':'back')+'.'};
  // Match the existing four gold quarters. From inside the tower at +X,
  // right on the dial is +Z. The moving tip sits on the indicated quarter.
  const a=(start%12)*Math.PI/6;
  place(marker,0,Math.round(560*(1-Math.cos(a))),Math.round(560*Math.sin(a)));
  // The vertical brass staff hangs behind the tip when the clue starts at
  // twelve or six. Horizontal clues use the visible gold quarter alone.
  if(start===6)place(hand,0,480,0);
  if(start===3||start===9)show(hand,false);
 }
 function init(r){r.goal.dial={...clue,solved:false,attempts:0,air:false};}
 const near=r=>r.body.grounded&&r.support===b.axis('back-face').support&&r.goal.step===4;
 function step(r,input,log){
  const g=r.goal,d=g.dial;
  if(g.step===3&&!r.body.grounded)d.air=true;
  if(!Number.isInteger(input.hand)||input.hand<1||input.hand>12||d.solved)return;
  if(!near(r)){log(r,'remote-hour',{hour:input.hand});return;}
  d.attempts++;d.solved=input.hand===answer;
  log(r,'clock-answer',{hour:input.hand,accepted:d.solved,attempts:d.attempts});
  if(!d.solved||open)return;
  open=true;show(door,false);show(marker,false);show(hand,false);
  log(r,'clock-open',{});
 }
 function allow(r,k,log){
  const d=r.goal.dial;
  if(k==='back-face'&&!d.air){log(r,'clock-miss',{reason:'central-gap'});return false;}
  if(k==='window'&&!d.solved){log(r,'clock-miss',{reason:'unsolved'});return false;}
  return true;
 }
 function label(r){
  const g=r.goal,d=g.dial;
  if(d.solved)return;
  if(g.step===3)return 'Jump to the dial   '+d.question;
  if(g.step===4)return (d.attempts?'Try again   ':'')+(near(r)?'MAP   Set hour   '+d.question:'Return to the dial');
 }
 return {map:stage.map(),begin,init,step,allow,label,near,get opened(){return open;}};
}
