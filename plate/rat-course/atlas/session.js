import {PLATE_SCALE as S,BASIS_SCALE} from '../../plate-movement.js';
import {connectedGround} from './ground.js';
import {directions} from './directions.js';
import {startWalk} from './walk.js';
import {drawAtlas} from './paint.js';

const hints={
 glass:'Use or zoom to focus   •   Map for levels   •   Blue follows 87',
 solid:'Use to drive   •   Gold marks the route   •   Green shows branches',
 avatar:'Use for first person   •   Map for directions or Back',
 inside:'Map to change course or step back'
};
const at=body=>({x:body.x/S,y:body.y/S,z:body.z/S});
const number=n=>String(n).padStart(2,'0');
export function openAtlas(ground,inspectionLanding=null){
 const world=connectedGround(ground),model=world.ratWorld;
 const {table}=model.atlas;
 let selected=1,walk=null,route=null,paint=null,reverse=false,tour=false;
 const area=n=>table[n-1].area;
 const name=n=>number(n)+'  '+area(n);
 function choose(n,backward=false,loop=false){
  if(!Number.isInteger(n)||n<1||n>100)return false;
  const r=walk?.r;
  selected=n;reverse=n===87&&backward;tour=loop&&n===1;
  route=directions(model,n,{spot:r?at(r.body):null,support:r?.support,physical:r?.district,reverse,tour});
  if(r)route.follow(at(r.body),r.support);
  paint=null;
  return true;
 }
 function start(player){
  if(!walk){
   const landing=inspectionLanding?.level===selected?inspectionLanding:null;
   walk=startWalk(world,selected,landing?.entry,player,trackSurface);choose(selected,reverse,tour);
   const q=route.target,b=walk.r.body;
   if(landing){
    const dx=landing.facing?.x??0,dz=landing.facing?.z??1,d=Math.hypot(dx,dz)||1;
    b.lookX=Math.round(dx/d*BASIS_SCALE);b.lookZ=Math.round(dz/d*BASIS_SCALE);b.lookPitch=landing.lookPitch;
   }else if(q){
    const x=q.x-b.x/S,z=q.z-b.z/S,d=Math.hypot(x,z)||1;
    b.lookX=Math.round(x/d*BASIS_SCALE);b.lookZ=Math.round(z/d*BASIS_SCALE);
   }
  }
  return walk.r;
 }
 function stop(){walk?.leave?.();walk=null;choose(selected,reverse);}
 function trackSurface(here){
  const former=walk.r.physical;
  walk.trackSurface(here);
  follow(former);
 }
 function advance(input,basis){
  const r=walk.r,former=r.physical;
  if(!walk.advance)return;
  walk.advance(input,basis);
  follow(former);
 }
 function follow(former){
  const {r}=walk;
  if(r.phase==='void')return;
  // A missed lip can leave us well below the intended path. Give directions
  // from that landing. Looking at a map never moves the avatar.
  if(!tour&&former!==r.physical&&r.physical===99&&selected!==99&&selected!==87)choose(selected,reverse);
  route.follow(at(r.body),r.body.grounded?r.support:null);
 }
 function status(layer){
  if(!walk){
   if(tour)return 'Jungle circuit   •   01  /  25  /  99  /  03  /  37  /  01';
   if(selected===87)return 'End of Worlds   •   99 crossings   •   '+(reverse?'Reverse':'Forward');
   return (selected===1?'Survey and adapted route':'Adapted walk')+'   •   Neighbors  '+
    table[selected-1].adjacent.map(number).join(' / ');
  }
  const {r}=walk;
  if(r.phase==='void')return 'Outside the map   •   Map to end the walk';
  if(tour&&!route.target)return 'Back at the stage   •   Map for levels';
  if(!route.target)return 'End of route   •   Map to continue';
  if(layer==='glass'||layer==='solid')return 'Walking on '+(r.district?name(r.district):'shared ground')+'   •   You stay here';
  const p=route.target,dy=(r.body.y/S-p.y),dir=dy>80?'Climb':dy< -80?'Down':'Ahead';
  const goal=route.region;
  return dir+'   •   '+(goal===87?'87  Through road':name(goal));
 }
 const caption=()=>tour?'Jungle circuit   •   '+route.index+' / '+route.plan.length:walk?'To '+name(selected)+'   •   On '+(walk.r.district?name(walk.r.district):'shared ground'):name(selected);
 function view({layer,id,actor,outside,pane}){
  const short=status(layer),r=walk?.r;
  return {layer,device:id,model,walk:true,selected,actor,outside,pane,level:r?.level??selected,
   physical:r?r.physical:null,district:r?.district??null,support:r?.support,ticks:r?.clock??0,phase:r?.phase,plan:route.plan,
   reverse,tour,target:route.target,short,message:short,hint:hints[layer],racers:[]};
 }
 function draw(c,v,w,h,options){
  paint=drawAtlas(c,model,v,w,h,options);
 }
 function picked(u,v,layer){
  if(!paint||paint.follow||!['glass','solid'].includes(layer))return null;
  const tag=paint.tags.find(t=>t.id.startsWith('region-')&&Math.abs(u*912-t.x)<t.w/2&&Math.abs(v*666-t.y-82)<t.h/2);
  return tag?+tag.id.slice(7):null;
 }
 choose(1);
 return {world,model,choose,start,stop,advance,caption,status,view,draw,picked,name,
  get selected(){return selected;},get tour(){return tour;},get route(){return route;},get reverse(){return reverse;},get r(){return walk?.r;}};
}

// These are pages of the existing Nested QWERTY instance, including on touch.
// Labels on the keys stay short. The selected map keeps its full title.
export function atlasPanel(ctx,host,page='walk',offset=0){
 const {atlas,layer,active,select,resume,focus,back,leave,end,practice}=host;
 const {model,name,selected:n,r,reverse}=atlas,table=model.atlas.table,info=table[n-1];
 const show=(p='walk',at=0)=>atlasPanel(ctx,host,p,at);
 const item=(id,label,short,run,pressed=false)=>({id:'rat-'+id,label,short,run,pressed});
 const leavePage=()=>host.walking?show():host.root();
 const choose=k=>{if(select(k))resume();};
 const option=k=>item('level-'+k,name(k),number(k)+' '+table[k-1].area.slice(0,8),()=>choose(k),n===k);
 if(page==='levels')return ctx.show({id:'rat-levels',title:'Walk the connected map',
  description:r?'Choose a destination. Your avatar stays on the current ground.':'Choose a route to explore. Jungle practice and its starting places stay separate.',
  items:Array.from({length:10},(_,i)=>{
   const first=10*i+1,label=first+'–'+(first+9);
   return item('levels-'+i,label,label,()=>show('ten',10*i),n>=first&&n<first+10);
  }),back:leavePage});
 if(page==='ten')return ctx.show({id:'rat-levels-'+offset,title:'Levels '+(offset+1)+'–'+(offset+10),
  description:r?'Mark a route from your current position.':'Preview a route on the cabinet glass.',
  items:Array.from({length:10},(_,i)=>option(offset+i+1)),back:()=>show('levels')});
 if(page==='neighbors')return ctx.show({id:'rat-neighbors',title:'Around '+name(n),
  description:'Follow the blue through road or the local junctions. The white bars mark district boundaries.',
  items:info.adjacent.map(option),back:()=>show()});
 if(page==='notes'){
  const c=model.courses[n-1],title=n===1?'Jungle Cliffside  •  Safe Side Jungle':name(n);
  return ctx.show({id:'rat-notes',title,
   description:'Source and adaptation  •  '+c.known+'   Open design  •  '+c.open,
   items:[item('notes-back','Return to route','Back',()=>show())],back:()=>show()});
 }
 if(page==='help')return ctx.show({id:'rat-walk-help',title:'Walking the map',
  description:'The pink mark shows your location. Gold leads toward the selected route. Follow blue to a new district. White bars divide districts. Use or scroll in for a solid view, map control and first person. Map and Backspace step out. This walk has no ticket or awards.',
  items:[item('walk-help-back','Return to route','Back',()=>show())],back:()=>show()});
 if(page==='end')return ctx.show({id:'rat-walk-end',title:'End this walk?',
  description:'Return to the cabinet and choose another departure on the glass.',
  items:[item('stay','Keep walking','Stay',resume),item('stop','End the walk','End',()=>{end();resume();})],
  back:()=>show()});
 const rootBack=()=>back()?resume():leave();
 const act=active?'Resume':layer==='glass'?'Focus':r?'Resume':'Walk';
 const actions=host.walkBlock?[]:[item('walk-focus',act+'   '+name(n),act,()=>{if(!active)focus();resume();})];
 if(layer==='avatar')actions.push(item('eye','Enter first person','Enter',()=>{focus();resume();}));
 actions.push(item('levels','Choose a level','Levels',()=>show('levels')));
 if(!r&&n===1)actions.push(item('circuit',atlas.tour?'Walk only the Jungle':'Jungle circuit through 25, 99, 3 and 37',atlas.tour?'Jungle':'Circuit',()=>{select(1,false,!atlas.tour);resume();}));
 if(n!==87)actions.push(item('near','Neighboring districts','Nearby',()=>show('neighbors')),
  item('road','End of Worlds','Road 87',()=>choose(87)));
 else if(!r)actions.push(item('direction',reverse?'Walk forward':'Walk in reverse',reverse?'Forward':'Reverse',()=>{select(87,!reverse);resume();}));
 if(r?.district&&r.district!==n)actions.push(item('here','See '+name(r.district),'Here',()=>choose(r.district)));
 actions.push(item('notes','Manuscript and design notes','Notes',()=>show('notes')),
  item('walk-help','Map and controls','Guide',()=>show('help')));
 if(r)actions.push(item('end','End this walk','End walk',()=>show('end')));
 else{
  if(host.challenge)actions.push(item('trials','Practice this course','Trials',host.challenge));
  if(practice)actions.push(item('practice','Safe Side Jungle practice','Practice',()=>{practice();host.root();}));
 }
 actions.push(item('back',layer==='glass'?'Leave the cabinet':'Back one layer',layer==='glass'?'Leave':'Back',rootBack));
 return ctx.show({id:'rat-walk',title:atlas.caption(),description:host.walkBlock||atlas.status(layer)+'   •   '+hints[layer],items:actions,back:rootBack});
}
