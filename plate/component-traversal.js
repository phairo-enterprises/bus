import {compileMovement,MOVEMENT_COMPONENTS,PLATE_HZ} from './plate-movement.js';

const pickups=[
  {x:96,y:400,value:0,component:'janky'},
  {x:544,y:400,value:0,component:'dicey'}
];
const course={
  campaign:'World’s Fastest',spawn:[320,400],exit:[320,332],next:null,
  platforms:[[8,400,624],[272,332,96]],coins:pickups,checkpoints:[],
  description:'Start as Gravy Guy. Take Janky Jai on the left or Dicey Dive on the right. Return to the middle and land on the upper finish platform.'
};
export const componentTraversals=[
  {...course,id:'component-fork',name:'Component fork',componentRoute:{start:'gravy',cooldownTicks:0}},
  {...course,id:'component-fork-cooldown',name:'Component fork · timed switches',componentRoute:{start:'gravy',cooldownTicks:2*PLATE_HZ}}
];

const libraryPrefix='wf.movement-library.v1/';
export function createMovementLibrary(storage) {
  const entries=new Map();
  function load(key){
    if(!key?.startsWith(libraryPrefix))return;
    try {
      const source=JSON.parse(storage.getItem(key));
      const plan=compileMovement(typeof source==='string'?MOVEMENT_COMPONENTS[source]:source);
      entries.set(key,{source,name:plan.name});
    } catch {}
  }
  function refresh(){
    try {for(let i=0;i<storage.length;i++)load(storage.key(i));}catch{}
  }
  function install(source){
    const plan=compileMovement(typeof source==='string'?MOVEMENT_COMPONENTS[source]:source);
    const key=libraryPrefix+(typeof source==='string'?'preset/':'file/')+encodeURIComponent(plan.id);
    entries.set(key,{name:plan.name,source:structuredClone(source)});
    try {storage.setItem(key,JSON.stringify(source));}catch{}
  }
  function list(){refresh();return [...entries.values()];}
  return {install,list};
}
