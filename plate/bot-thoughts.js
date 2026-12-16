// A thought selects one input for the owner's next admitted game turn.
// This module owns no body, clock, save, network, destination or score.
import {validateTutorialMacro} from './tutorial-macro.js';

const inverse={left:'right',right:'left',forward:'backward',backward:'forward',
  'dash-left':'dash-right','dash-right':'dash-left','dash-forward':'dash-backward','dash-backward':'dash-forward'};
const actions=new Set([...Object.keys(inverse),'wait','jump','dash']);
const modes=['keep','command','opposite'];
const bounded=16;
const numeric=n=>Number.isFinite(n)&&n>=0;
const hasInput=v=>v.stick?.strength||v.forward||v.backward||v.left||v.right||
  v.jump||v.dive||v.jumpHeld||v.diveHeld||v.dash||v.clutch;

export function botSteps(sequence){
  validateTutorialMacro(sequence);
  return sequence.map(({action,ticks})=>{
    if(!actions.has(action))throw Error('Only ordinary movement is available here.');
    return {action,ticks};
  });
}

function controls(action,previous){
  const dash=action.startsWith('dash'),input={};
  if(dash&&!previous.startsWith('dash'))input.dash=true;
  if(action==='jump'){
    input.jumpHeld=true;
    if(action!==previous)input.jump=true;
  }else if(action!=='wait'&&action!=='dash')input[dash?action.slice(5):action]=true;
  return input;
}

export function createBotThoughts({owner,game,commitment=50,allows}){
  if(!owner||!numeric(commitment)||!allows(game))throw Error('Choose a local participant and a playable game.');
  const play={kind:'play',urgency:commitment};
  const direct={kind:'control',urgency:Infinity};
  const queue=[play],saved=[];
  let active=true,manual=false,response='keep',selected=play;
  function remove(v){
    const i=queue.indexOf(v);
    if(i!==-1)queue.splice(i,1);
    if(selected===v)selected=play;
  }
  function push(value){
    // Stable among peers. A running game wins a tie until its own finish.
    const at=queue.findIndex(t=>t.urgency<value.urgency);
    queue.splice(at<0?queue.length:at,0,value);
    return true;
  }
  function request(target,urgency){
    if(!active||!numeric(urgency)||!allows(target))return false;
    if(urgency>commitment){
      // A new immediate trip cancels old-game work. A held human input
      // still has to be released before the new registration can begin.
      for(const t of queue.slice())if(t.kind==='action')remove(t);
    }
    const prior=queue.find(t=>t.kind==='game');
    if(prior)remove(prior);
    return target===game||push({kind:'game',target,urgency});
  }
  function command(sequence){
    if(!active||manual||queue.length>=bounded||queue.some(t=>t.kind==='game'&&t.urgency>commitment))return false;
    return push({kind:'action',steps:botSteps(sequence),index:0,elapsed:0,previous:'',urgency:Number.MAX_VALUE});
  }
  function suggest(sequence){
    if(!active)return false;
    const steps=botSteps(sequence);
    if(response==='command')return command(steps);
    if(response==='opposite'&&steps.every(s=>Object.hasOwn(inverse,s.action)))
      return command(steps.map(({action,ticks})=>({action:inverse[action],ticks})));
    // Jump, for instance, has no authorised inverse. Keep the suggestion.
    if(saved.length>=bounded)return false;
    saved.push(steps);
    return true;
  }
  function release(){
    manual=false;remove(direct);
  }
  function pilot(on){
    if(!active||typeof on!=='boolean')return false;
    release();
    if(on){
      // A later handback must never resume a partly consumed macro.
      for(const thought of queue.slice())if(thought.kind==='action')remove(thought);
      manual=true;push(direct);
    }
    return true;
  }
  function decide(input={},finished=false){
    if(!active)return null;
    if(manual||hasInput(input)){
      if(!queue.includes(direct))push(direct);
    }else remove(direct);
    selected=finished?queue.find(t=>t!==play)??play:queue[0];
    if(selected===direct)return {kind:'control',input};
    if(selected===play)return play;
    if(selected.kind==='game')return {...selected,immediate:selected.urgency>commitment};
    const step=selected.steps[selected.index],action=step.action;
    const result={kind:'action',action,input:controls(action,selected.previous)};
    selected.previous=action;
    if(++selected.elapsed>=step.ticks){
      selected.elapsed=0;
      if(++selected.index===selected.steps.length)remove(selected);
    }
    return result;
  }
  function entered(target){
    if(!active||!allows(target))return false;
    queue.splice(0,queue.length,play);
    saved.length=0;game=target;selected=play;manual=false;
    return true;
  }
  return {request,command,suggest,pilot,decide,entered,release,
    respond(mode){
      if(!active||!modes.includes(mode))return false;
      response=mode;return true;
    },
    accept(){
      if(!saved.length||!command(saved[0]))return false;
      saved.shift();return true;
    },
    clear(){if(active)entered(game);},
    close(){active=false;release();queue.length=0;saved.length=0;},
    status(detail=true){
      const pending=queue.find(t=>t.kind==='game');
      return {owner,game,commitment,manual,active,response,thought:selected.kind,
        pending:pending&&{target:pending.target,urgency:pending.urgency},
        actions:queue.filter(t=>t.kind==='action').length,suggestions:detail?structuredClone(saved):undefined};
    }
  };
}
