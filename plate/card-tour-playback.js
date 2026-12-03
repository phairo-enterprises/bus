const storageKey='max.local-demo.card-courtyard-tour.v1';
const tickMilliseconds=20;
export async function createArcadeTourSimulation(source='fresh',saved=null){
  const engine=await import('./card-tour-engine.js');
  return engine.createArcadeTourSimulation(source,saved);
}

export function createArcadeTourPlayback(onChange=()=>{},environment=globalThis){
  let simulation=null,view=null,timer=null,running=false,generation=0,frames=0;
  let outstanding=null;
  const storage=()=>environment.localStorage;
  function hasSave(){try{return !!storage().getItem(storageKey);}catch{return false;}}
  function persist(){
    if(simulation)try{storage().setItem(storageKey,JSON.stringify(simulation.save()));}catch{}
  }
  function publish(){onChange(view);}
  function schedule(ms=tickMilliseconds){
    if(running && timer===null && !outstanding)timer=environment.setTimeout(advance,ms);
  }
  async function advance(){
    timer=null;if(!running||!simulation)return;
    const when=generation,current=simulation,started=Date.now();
    try{
      outstanding=current.step();
      const next=await outstanding;
      if(when!==generation || simulation!==current)return;
      view=next;
      if(!running && view.status!=='ended')view={...view,status:'paused'};
      if(view.status==='ended')running=false;
      if(++frames%50===0 || !running)persist();
      publish();
    }catch(error){
      if(when!==generation)return;
      running=false;persist();view={...current.read(),status:'paused',error:error.message};publish();
    }finally{
      if(when===generation){outstanding=null;schedule(Math.max(0,tickMilliseconds-(Date.now()-started)));}
    }
  }
  function close(){
    generation++;running=false;environment.clearTimeout(timer);timer=null;outstanding=null;
    persist();simulation=null;view=null;publish();
  }
  async function start(checkpoint='fresh'){
    close();const when=generation;
    let saved;
    if(checkpoint==='resume'){
      try{saved=JSON.parse(storage().getItem(storageKey));}catch{}
      if(!saved)throw Error('There is no saved courtyard tour on this device.');
      checkpoint=saved.source;
    }
    const current=await createArcadeTourSimulation(checkpoint,saved);
    if(when!==generation)return null;
    simulation=current;view=current.read();running=view.status!=='ended';frames=0;persist();publish();schedule();return view;
  }
  function pause(){
    if(!running)return;
    running=false;environment.clearTimeout(timer);timer=null;
    view={...simulation.read(),status:'paused'};persist();publish();
  }
  function resume(){
    if(!simulation || running || simulation.read().status==='ended')return;
    running=true;view=simulation.read();publish();schedule();
  }
  return {start,read:()=>view,hasSave,pause,resume,close};
}
