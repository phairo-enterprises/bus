import {compileMovement} from './plate-movement.js?v=void-20261202-1';
import {advanceChartBody,chartInputs as inputs} from './plate-chart-movement.js';
import {createTraversal} from './vector-traversal.js';

const turns={north:0,south:Math.PI,west:-Math.PI/2,east:Math.PI/2};

function contains(polygon,x,y){
  let sign=0;
  for(let i=0;i<polygon.length;i++){
    const [ax,ay]=polygon[i],[bx,by]=polygon[(i+1)%polygon.length];
    const cross=(bx-ax)*(y-ay)-(by-ay)*(x-ax);
    if(Math.abs(cross)<1e-7)continue;
    if(sign && sign!==Math.sign(cross))return false;
    sign=Math.sign(cross);
  }
  return true;
}

function fits(polygon,actor,radius){
  return [-radius,radius].every(dx=>[-radius,radius].every(dy=>contains(polygon,actor.x+dx,actor.y+dy)));
}

// Poses stay in the authored chart. Convert to the same fixed-point body and
// movement instruction set as Subgame Zero for each admitted input interval.
function move(state,action,chart,definition,plan){
  const actor=state.actors[state.player],mover=state.actors[state.mount??state.player];
  const target=turns[action],before={x:mover.x,y:mover.y};
  if(definition.face && !definition.face(state,mover,target))return null;
  const {scale,radius,ticks}=definition;
  const prior=state.motion;
  const previous=prior?.id===mover.id && prior.plateId===actor.plateId && prior.component===mover.component?prior.body:null;
  const {x,y,body,points}=advanceChartBody(actor,action,{bounds:chart.bounds,scale,radius,ticks,plan,
    accepts:(x,y)=>fits(chart.polygon,{x,y},radius) && (definition.canMove?.(state,mover,before,x,y)??true),
    heightAt:chart.heightAt},previous);
  state.motion=body?{id:mover.id,plateId:actor.plateId,component:mover.component,body}:null;
  actor.x=x;actor.y=y;
  if(!definition.face)actor.facing=mover.facing=target;
  if(state.mount)Object.assign(mover,{x:actor.x,y:actor.y});
  definition.moved?.(state,mover,before);
  if(points.length<=1 || points[0].x===points.at(-1).x && points[0].z===points.at(-1).z)return null;
  return createTraversal({space:'simulated',frame:actor.plateId,unit:'plate-fixed',mover:state.mount??actor.id,
    mode:state.mount?'riding':'on-foot',points});
}

// State, script effects, actor ownership and the traversal which caused them
// commit together. Transactions on the same slot serialize across tabs.
function openStore(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('max.plate-journals',2);
    request.onupgradeneeded=()=>{
      for(const name of ['slots','traversals','sources']){
        if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name);
      }
    };
    request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result);};
    request.onerror=()=>reject(request.error);
  });
}

export function createPlateCampaign(definition,profile,imported){
  const slot=definition.id+'/'+profile+(imported?'/'+imported.slot:''),plans=Object.fromEntries(Object.entries(definition.components)
    .map(([id,component])=>[id,compileMovement(component)]));
  let database,presented,lastState;
  function travel(state,action){
    const actor=state.actors[state.player],component=state.actors[state.mount??state.player].component;
    return move(state,action,definition.chart(actor.plateId),definition,plans[component]);
  }
  function count(state,duration){
    return Math.floor(duration/definition.interval(state));
  }
  function options(state){
    const actor=state.actors[state.player];
    const exits=definition.contacts(actor.plateId).filter(exit=>
      definition.canCross(state,exit) && fits(exit.region,actor,definition.radius) &&
      fits(exit.arrival,actor,definition.radius) && fits(definition.chart(exit.to).polygon,actor,definition.radius));
    return {exits,scripts:definition.offers(state)};
  }
  function view(state){
    const actor=state.actors[state.player],chart=definition.chart(actor.plateId);
    const {exits,scripts}=options(state);
    const actions=[...scripts.map(({id,label})=>({action:id,label})),...exits.map(({id,to})=>
      ({action:'cross:'+id,label:'Enter '+definition.chart(to).label}))];
    const primary=actions[0]?.action;
    return {...definition.view(state),plateCampaign:true,budgetSlot:slot,room:actor.plateId,roomLabel:chart.label,bounds:chart.bounds,revision:state.revision,
      avatar:{id:actor.id,name:actor.name,x:actor.x,y:actor.y,height:chart.heightAt?.(actor.x,actor.y)??0,facing:actor.facing},bodyStates:Object.values(state.actors),
      mode:state.mount?'riding':'on-foot',records:state.records.filter(record=>!record.actor || record.actor===actor.id),
      offers:actions,editionActions:[...Object.keys(inputs).map(action=>({action,label:action})),...actions,
        ...(primary?[{action:'interact',label:'Use',shortcut:true}]:[])]};
  }
  async function transaction(action,duration=null){
    database??=openStore().catch(error=>{database=null;throw error;});
    const db=await database,expected=presented;
    let initial=imported;
    if(action==null && imported?.load){
      const exists=await new Promise((resolve,reject)=>{
        const read=db.transaction('slots').objectStore('slots').getKey(slot);
        read.onsuccess=()=>resolve(read.result!==undefined);
        read.onerror=()=>reject(read.error);
      });
      if(!exists)initial=await imported.load();
    }
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['slots','traversals','sources'],'readwrite'),slots=tx.objectStore('slots');
      let state,failure;
      tx.onerror=()=>reject(failure??tx.error);
      tx.onabort=()=>reject(failure??tx.error);
      tx.oncomplete=()=>{
        try{presented=state.revision;lastState=state;resolve(view(state));}
        catch(error){reject(error);}
      };
      const read=slots.get(slot);
      read.onsuccess=()=>{
        try{
          state=read.result??initial?.state??definition.start(profile);
          if(action==null){
            if(!read.result){
              if(imported)tx.objectStore('sources').add(initial.source,slot);
              slots.add(state,slot);
            }
            return;
          }
          if(state.revision!==expected)throw Object.assign(Error('The plate has a newer revision.'),{status:409});
          const actor=state.actors[state.player],{exits,scripts}=options(state);
          if(action==='interact')action=scripts[0]?.id??(exits[0]?'cross:'+exits[0].id:null);
          state.lastRecord=null;
          if(Object.hasOwn(inputs,action)){
            const n=duration===null?1:count(state,duration);
            for(let step=0;step<n;step++){
              const route=travel(state,action);
              if(route)tx.objectStore('traversals').add(route,[slot,state.revision+1,step]);
            }
          }else if(action==='wait' && duration!==null){
            for(let step=0;step<count(state,duration);step++)definition.idle?.(state);
          }else{
            const exit=exits.find(item=>'cross:'+item.id===action);
            const script=scripts.find(item=>item.id===action);
            if(exit){
              actor.plateId=exit.to;
              if(state.mount)state.actors[state.mount].plateId=exit.to;
              definition.crossed?.(state,exit);
            }else if(script)definition.perform(state,script);
            else throw Object.assign(Error('The plate does not offer that action.'),{status:409});
          }
          state.revision++;
          slots.put(state,slot);
        }catch(error){failure=error;tx.abort();}
      };
    });
  }
  function submitTurn(action,duration){
    if(![500,1000].includes(duration) || !(action==='wait' || Object.hasOwn(inputs,action)))return false;
    return transaction(action,duration);
  }
  function* predictTurn(action,duration){
    if(!lastState || !Number.isFinite(duration) || duration<=0 || duration>5000)return;
    const state=structuredClone(lastState);
    for(let step=0;step<count(state,duration);step++){
      if(Object.hasOwn(inputs,action))travel(state,action);
      else if(action==='wait')definition.idle?.(state);
      const actor=state.actors[state.player],chart=definition.chart(actor.plateId);
      yield {...actor,height:chart.heightAt?.(actor.x,actor.y)??0,bikeFacing:state.mount?state.actors[state.mount].facing:null};
    }
  }
  return {open:()=>transaction(),retry:()=>transaction(),input:transaction,submitTurn,predictTurn};
}
