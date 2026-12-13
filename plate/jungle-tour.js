import {PLATE_HZ,PLATE_SCALE as unit} from './plate-movement.js?v=void-20261202-1';
import {crossSection,standingOn} from './survey-support.js';

// The starting T and ramp use triangle contacts outside the rectangular
// walking graph. Each turn names a real support. The last turn joins the
// shared basin, where the existing walking graph handles the cabinets.
const descent=[
  ['s9-tee-02-001',35,-6531],['s9-tee-02-001',38,-5980],
  ['s9-basin-04-001',30,-5870],['s9-tee-02-001',45,-5530],
  ['s9-tee-02-001',132,-5290],['s9-basin-04-001',195,-5010],['s9-basin-04-001',260,-4850],
  ['s9-basin-04-002',350,-4655],['s9-basin-04-002',190,-4250],['s9-basin-04-002',24,-3960],
  ['s9-basin-05-007',-90,-3795],['s9-basin-05-004',-304,-3548],['s9-basin-05-010',-495,-3250],
  ['s9-basin-03-001',-560,-3020]
];
// Signed World coordinates for the narrow turns around the shelf and
// the western divider. The same route in reverse returns to the Spiral.
const crossing=[[405,-90],[405,-785]];
const aisles={
  'subgame-0':[[405,-785],[-850,-2210],[-2470,-2210]],
  'subgame-2':[[405,-785]],
  'hollow-soul':[[-6600,100],[-6600,730],[-8210,730],[-8210,2430],[-9410,2430],
    [-9960,2700],[-12100,2700],[-12100,760]]
};

export function jungleTour(map,stations){
  const space=map.space,deck=space.residentSupport?.get('s9-basin-03-001');
  const spiral=map.worldLayout?.places.find(p=>p.id==='spiral');
  const rat=stations.find(d=>d.id==='subgame-2');
  if(!deck || !spiral || !rat)return;
  const turns=[];
  function add(x,z,fields={}){
    return turns.push({x,z,y:deck.floor,...fields,next:turns.length+1})-1;
  }
  function via(points){for(const [x,z] of points)add(x,z,{direct:true});}
  function visit(d){add(d.x+d.normalX*90,d.z+d.normalZ*90,{view:true});}
  const approach=[];
  for(const [support,x,z] of descent){
    const feet=standingOn(space,x,z,support);
    if(!feet)return;
    approach.push(add(x,z,{support,y:feet[1],direct:true}));
  }
  const basin=turns.length;
  via(crossing.slice().reverse());
  const join=add(spiral.x,spiral.z);
  via(crossing);
  visit(rat);
  via(crossing.slice().reverse());
  add(spiral.x,spiral.z);
  const home=add(390,116);
  const choices=stations.map(d=>{
    const from=turns.length,points=aisles[d.id]??[];
    via(points);
    visit(d);
    via(points.slice().reverse());
    if(d.id==='subgame-0' || d.id==='subgame-2')via([crossing[0]]);
    turns.at(-1).next=join;
    return from;
  });
  function start(body){
    const x=body.x/unit,y=body.y/unit,z=body.z/unit;
    if(y===deck.floor)return join;
    // A recent clip can end along the approach instead of at the spawn.
    let best=Infinity,first=0;
    for(const index of approach){
      const p=turns[index],distance=Math.hypot(p.x-x,p.y-y,p.z-z);
      if(distance<best){best=distance;first=index;}
    }
    return first;
  }
  function on(body,id){
    return body.grounded && crossSection(space,body.x/unit,body.z/unit)
      .some(q=>q.id===id && q.top*unit===body.y);
  }
  function advance(body,index,blocked,elapsed){
    const p=turns[index],x=body.x/unit,z=body.z/unit;
    if(!body.grounded)return index;
    if(p.support && body.y===deck.floor*unit && on(body,deck.id))return basin;
    if(Math.hypot(p.x-x,p.z-z)>=12 || (p.support?!on(body,p.support):body.y!==deck.floor*unit))return index;
    if(p.view && blocked<PLATE_HZ/2)return null;
    return index===home?choices[Math.floor(elapsed/(6*PLATE_HZ))%choices.length]:p.next;
  }
  return {turns,targets:turns.map(p=>[p.x,p.z,deck.id]),start,advance,
    onBoard:body=>body.x>deck.maxX*unit && on(body,'spiral-board-1')};
}
