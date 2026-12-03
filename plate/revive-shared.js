import {projectRevive} from './revive-scene.js';

const closed={visible:false,phase:'idle',status:'',result:null,plate:null};
const stepMs=1000/30;
export function createSharedReviveScene(mode,send,watch=false){
  const visitId=crypto.randomUUID();
  let current=closed,stopped=false,fatal=false,busy=false,flight=null,releasing=null;
  let queue=[],ack=0,nextPoll=0,lastSample=null,carry=0,fire=false,grab=false;
  const request=(action,inputs=[])=>send({mode,visitId,action,inputs});
  function apply(receipt){
    const {state,names,id,accepted}=receipt;
    if(!state?.players || !names || !Number.isSafeInteger(state.tick) ||
        (!watch && (!id || !Number.isSafeInteger(accepted) || accepted<ack || accepted>(queue.at(-1)?.seq??ack))))
      throw new Error('Invalid Revive room receipt.');
    if(!watch){
      ack=accepted;queue=queue.filter(cmd=>cmd.seq>ack);
    }
    if(stopped)return;
    if(watch && !Object.keys(names).length){
      if(!current.visible)throw new Error('No players in that Revive room. Retry when someone joins.');
      current={...current,ended:true,status:'The Revive room is empty.'};
    }else current=projectRevive(state,names,mode,id,watch);
  }
  async function open(){
    if(stopped)throw new Error('Revive visit closed.');
    flight=request(watch?'watch':'join');
    apply(await flight);
    return current;
  }
  function pulse(action){
    if(watch || fatal || current.phase!=='playing')return false;
    if(action==='fire')fire=true;
    else if(action==='grab' && mode==='round')grab=true;
    else return false;
    return true;
  }
  function advance(now,held={}){
    if(!current.visible || current.ended || (busy && watch) || fatal || stopped)return current;
    if(!watch && current.phase==='playing'){
      carry+=lastSample===null?0:Math.max(0,Math.min(now-lastSample,200));
      while(carry>=stepMs && queue.length<6){
        carry-=stepMs;
        const axis=name=>Math.sign(held[name]||0);
        const cmd={seq:(queue.at(-1)?.seq??ack)+1,x:axis('x'),y:axis('y'),dx:axis('dx'),dy:axis('dy'),fire:Number(fire)};
        if(mode==='round')cmd.grab=Number(grab);
        if(cmd.x || cmd.y || cmd.dx || cmd.dy || fire || grab)queue.push(cmd);
        fire=grab=false;
      }
      carry=Math.min(carry,stepMs);
    }
    lastSample=now;
    if(!busy && now>=nextPoll){
      busy=true;
      nextPoll=now+(watch?400:125);
      flight=request(watch?'watch':'sync',queue.slice()).then(apply).catch(error=>{
        if(stopped)return;
        fatal=[400,401,403,404,410].includes(error.status);
        current={...current,ended:fatal,status:error.message};
        nextPoll=now+Math.max(1500,error.retryAfterMs||0);
      }).finally(()=>{busy=false;});
    }
    return current;
  }
  function pause(){lastSample=null;carry=0;fire=grab=false;}
  function stop(){
    if(stopped)return releasing;
    stopped=true;current=closed;
    // Serialize release after the last join/sync, including a lost join response.
    releasing=watch?Promise.resolve():Promise.resolve(flight).catch(()=>{}).then(()=>request('leave'));
    return releasing;
  }
  return {shared:true,watch,open,pause,stop,advance,pulse,getState:()=>current};
}
