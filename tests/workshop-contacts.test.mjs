import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary,createWorkshop,composeWorkshop} from '../plate/plate-workshop.js';
import {PLATE_SCALE as S,spawnPlateBody,restsOnSurface,stepPlateBody,wireSlopeContact} from '../plate/plate-movement.js';
import {workshopVerticalSpan,slideWorkshopShape} from '../plate/workshop-contacts.js';

const library=createPieceLibrary([],null);
const base={places:[],signature:'fixture',space:{radius:16,floor:430,width:900,minX:-900,minZ:-900,maxZ:900,
  plates:[{id:'ground',minX:-900,maxX:900,minZ:-900,maxZ:900,floor:430,thickness:25}],solids:[]}};
const editor=()=>{
  let saved;
  return createWorkshop({storage:{getItem:()=>saved,setItem:(_,raw)=>{saved=raw;}},library});
};
const compose=workspace=>composeWorkshop(base,workspace.projected(),library,[],'fixture').space;
const local=editor();
for(const [shape,x,turn] of [['sphere',100,1],['column',-100,0]]){
  local.place({name:shape,parts:[{asset:'shape/'+shape,x:0,y:0,z:0,turn:0,size:[80,60,40]}]},
    {x,y:80,z:0,turn});
}
const shared=editor();
shared.replaceRemote({plates:[{id:local.document.id,revision:1,owned:false,document:local.document}]});
const span=(solid,x,z,r=0)=>workshopVerticalSpan(solid,x*S,z*S,r*S,S);

test('local and subscribed placements have the same rotated faceted supports and open corners',()=>{
  assert.deepEqual(compose(local).roundSolids,compose(shared).roundSolids);
  const [sphere,column]=compose(shared).roundSolids;
  assert.deepEqual(span(sphere,100,0),{top:290*S,bottom:350*S});
  assert.deepEqual(span(column,-100,0),{top:290*S,bottom:350*S});
  assert.equal(span(sphere,119,39),null);
  assert.equal(span(column,-61,19),null);
  assert.equal(span(sphere,125,0),null);
  assert(span(sphere,100,25).top>290*S);
  const ring=span(sphere,100,20);
  // At half its depth the rendered section is between the 45° and 67.5°
  // latitude rings. Their straight edge determines both caps.
  const a=Math.PI/4,b=3*Math.PI/8,t=(.5-Math.cos(a))/(Math.cos(b)-Math.cos(a));
  const height=30*(Math.sin(a)+t*(Math.sin(b)-Math.sin(a)))*S;
  assert(Math.abs(ring.top-(320*S-height))<1.01);
  assert(Math.abs(ring.bottom-(320*S+height))<1.01);
  assert.deepEqual(span(sphere,111,8,16),span(sphere,100,0));
  assert(slideWorkshopShape(column,-200*S,0,18*S,0,324*S,32*S,0,S)>-140*S);
  assert.equal(slideWorkshopShape(column,-200*S,0,0,0,400*S,32*S,0,S),0);
});

test('movement lands, walks down the sphere, and strikes a suspended underside from below',()=>{
  const map={space:{...compose(shared),gravityFluid:{bottom:430}},platforms:[]},plan={stride:16,gravity:100,leap:0};
  const tick=(body,input={})=>stepPlateBody(body,input,plan,map,900*S);
  const actor=spawnPlateBody(100,275,map);actor.z=0;
  for(let i=0;i<200&&!actor.grounded;i++)tick(actor);
  assert.equal(actor.y,290*S);assert(restsOnSurface(map,actor));
  for(let i=0;i<29;i++)tick(actor,{right:true});
  assert(actor.y>290*S && actor.y<320*S);assert(actor.grounded);assert(restsOnSurface(map,actor));
  const underside=spawnPlateBody(-100,390,map);underside.z=0;underside.vy=-16*S;
  tick(underside);assert.equal(underside.y,(350+32)*S);
  assert.equal(underside.vy,0);assert.equal(underside.grounded,false);
});

test('a grounded sphere pose is recovered inside its original network coordinate cell',()=>{
  const map={space:compose(shared)},sphere=map.space.roundSolids[0],pitch=.029;
  const x=Math.round(134.981*S),z=0;
  const y=workshopVerticalSpan(sphere,x,z,16*S,S).top;
  const round=n=>Math.round(n/S/pitch)*pitch,pose={x:round(x),y:round(y),z:round(z)};
  const recovered=wireSlopeContact(map,pose,pitch);
  assert(recovered);assert(restsOnSurface(map,recovered));
  for(const key of ['x','y','z'])assert(Math.abs(recovered[key]/S-pose[key])<pitch/2);
});
