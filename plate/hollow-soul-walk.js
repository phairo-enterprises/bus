import {hollowSoulRooms,hollowSoulContacts} from './hollow-soul-native-geometry.js';
import {chartInputs,surveyChartStep} from './plate-chart-movement.js';

const exitsByRoom=new Map();
const roomFor=id=>Object.hasOwn(hollowSoulRooms,id) ? hollowSoulRooms[id] : null;
const center=points=>points.reduce(([x,y],[u,v])=>[x+u/points.length,y+v/points.length],[0,0]);
for(const contact of hollowSoulContacts) {
  for(let side=0;side<(contact.bidirectional ? 2 : 1);side++) {
    const id=contact.rooms[side];
    if(!exitsByRoom.has(id)) exitsByRoom.set(id,[]);
    const region=contact.regions[side],target=contact.rooms[1-side];
    const [x,y]=center(region);
    exitsByRoom.get(id).push({id:contact.id,action:'cross:'+contact.id,
      label:'Enter '+roomFor(target).label,x,y,region,target});
  }
}

export function hollowWalkExits(roomId) {
  return exitsByRoom.get(roomId)??[];
}

// Extracted native boundaries and contact patches are convex and include
// their border. A room transition requires contact with both surfaces.
function contains(polygon,x,y) {
  let side=0;
  for(let i=0;i<polygon.length;i++) {
    const [ax,ay]=polygon[i],[bx,by]=polygon[(i+1)%polygon.length];
    const turn=Math.sign((bx-ax)*(y-ay)-(by-ay)*(x-ax));
    if(side && turn && turn!==side)return false;
    if(turn)side=turn;
  }
  return true;
}
export function createHollowWalk(id='starter:K0') {
  const room=roomFor(id);
  if(!room)throw new RangeError('Unknown Hollow Soul room '+id);
  const [x,y]=center(room.polygon);
  return {room:id,x,y,revision:0};
}

export function stepHollowWalk(state,action) {
  const room=roomFor(state.room);
  if(!room)return state;
  const exits=exitsByRoom.get(state.room)??[];
  const moving=Object.hasOwn(chartInputs,action);
  const reachable=exits.filter(e=>contains(e.region,state.x,state.y));
  const {x,y}=surveyChartStep(state,action,1,(u,v)=>contains(room.polygon,u,v) ||
    reachable.some(e=>contains(roomFor(e.target).polygon,u,v)));
  if(moving && x===state.x && y===state.y)return state;
  if(moving && contains(room.polygon,x,y))return {...state,x,y,revision:state.revision+1};
  const exit=reachable.find(e=>(moving || e.action===action) && contains(roomFor(e.target).polygon,x,y));
  return exit ? {room:exit.target,x,y,revision:state.revision+1} : state;
}

function viewOf(state) {
  const room=roomFor(state.room),exits=exitsByRoom.get(state.room)??[];
  return {nativeMapWalk:true,revision:state.revision,room:state.room,roomLabel:room.label,
    avatar:{x:state.x,y:state.y},bounds:room.bounds,
    landmarks:[...room.landmarks,...exits.map(({id,label,x,y})=>({id,label,x,y}))],
    offers:exits.filter(e=>contains(e.region,state.x,state.y)).map(({action,label})=>({action,label}))};
}
export {viewOf as hollowWalkView};

// An exploration position has no journal permissions. Its save contains
// only the physical room and cursor, under an independent browser key.
export async function createNativeMapClient(storage) {
  const {createCriticalWalkExtension}=await import('./hollow-soul-critical-walk.js');
  const critical=createCriticalWalkExtension();
  const key='max.hollow-soul.map-walk.v1';
  let state=createHollowWalk();
  try {
    storage??=globalThis.localStorage;
    const saved=JSON.parse(storage?.getItem(key)??'null');
    if(saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) &&
       Number.isSafeInteger(saved.revision) && saved.revision>=0 &&
       (roomFor(saved.room) ? contains(roomFor(saved.room).polygon,saved.x,saved.y) : critical.isValid(saved))) {
      state={room:saved.room,x:saved.x,y:saved.y,revision:saved.revision};
    }
  } catch { /* Storage may be disabled for this browsing session. */ }
  function view() {
    if(!roomFor(state.room))return {...critical.view(state),nativeMapWalk:true,exploreFloor:critical.projectFloor,lightingChart:'critical'};
    const result=viewOf(state);
    if(critical.handles(state.room)){
      const extra=critical.view(state);
      if(extra) {
        result.offers.push(...extra.offers);
        result.landmarks.push(...extra.landmarks);
      }
    }
    return result;
  }
  function input(action) {
    if(action==='interact') action=view().offers[0]?.action;
    if(typeof action==='string') {
      let next=stepHollowWalk(state,action);
      if(next===state && critical.handles(state.room) && (!roomFor(state.room) || action.startsWith('cross:')))
        next=critical.step(state,action);
      if(next!==state) {
        state=next;
        try {storage?.setItem(key,JSON.stringify(state));} catch { /* Keep the in-memory visit. */ }
      }
    }
    return view();
  }
  return {open:view,input,retry:view};
}
