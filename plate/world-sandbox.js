import {createSandboxPopulation} from './sandbox-population.js';
import {createMobilePlates} from './sandbox-plates.js';
import {createHousingDemo} from './housing-demo.js';

export function createWorldSandbox(browser,{localActors=true}={}) {
  let population,mobile,attract,rehearsals,savePlayer;
  // Housing owns the local writer lease. Checkpoint the other simulations
  // before yielding and reopen their last turn when this tab acquires it.
  function checkpoint(){population?.checkpoint();mobile?.checkpoint();attract?.checkpoint();rehearsals?.checkpoint();savePlayer?.();}
  const housing=createHousingDemo(browser,{onYield:checkpoint,onAcquire(){
    population?.reload();mobile?.reload();attract?.reload();rehearsals?.reload();
  }});
  population=createSandboxPopulation(browser,()=>housing.canAdvance);
  mobile=createMobilePlates(population,browser,()=>housing.canAdvance);
  let online=false;
  let sharedPopulation;
  function populationForFrame(sample,tick){
    if(!online || sample?.version!==1 || !Number.isInteger(sample.seed) || sample.seed<0 || sample.seed>0xffffffff ||
      !Number.isSafeInteger(sample.tick) || sample.tick<0 || !Number.isSafeInteger(tick) || tick<0){
      sharedPopulation=null;
      return population;
    }
    if(sharedPopulation?.seed!==sample.seed)sharedPopulation=createSandboxPopulation(browser,()=>false,sample.seed);
    sharedPopulation.sampleTick(tick);
    return sharedPopulation;
  }
  function step(map,body,scale){
    if(online || !localActors)return;
    housing.attach(map);
    housing.setFundedPlots(population.fundedPlots);
    housing.advance(1,body);
    if(housing.canAdvance){
      mobile.advance(map,body,scale);
      if(body)rehearsals?.step(map);
    }
  }
  function setOnline(value){
    if(value===online)return;
    online=value;
    housing.setOnline(value);
    if(value){mobile.detach();housing.detach();}
    else sharedPopulation=null;
  }
  // Keep the saved demo and its writer lease intact. The four couriers
  // belong to an explicit local demo, not ordinary Free spawn.
  return {get localActors(){return localActors;},enableLocalActors(){localActors=true;},
    population,mobile,housing,step,setAttractRecorder(recorder){attract=recorder;},
    setRehearsals(recorder){rehearsals=recorder;},
    onSavePlayer(callback){savePlayer=callback;},setOnline,populationForFrame,get online(){return online;},
    get visiblePopulation(){return sharedPopulation??population;}};
}

export function sandboxPanel(sandbox){
  const node=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const root=node('section'),counts=node('p'),scenario=node('p'),ledger=node('p'),clue=node('p');
  const status=node('p'),work=node('p'),market=node('p'),receipts=node('ol');
  const hunger=node('meter'),meal=node('p'),recent=node('p'),hungerLabel=node('label','Hunger ');
  hunger.min=0;hunger.max=100;hungerLabel.append(hunger);status.setAttribute('role','status');
  const bots=node('select'),human=node('input'),observe=node('button','Record field observation'),
    guess=node('button','Investigate assignment'),refresh=node('button','Refresh register');
  human.type='number';human.min='1';human.max='100';human.value='1';
  const botLabel=node('label','Resident '),humanLabel=node('label','Human number (1–100) ');
  botLabel.append(bots);humanLabel.append(human);
  const sim=sandbox.population;
  const botOptions=node('optgroup'),residents=node('optgroup');
  botOptions.label='Bots';residents.label='Simulated residents';
  for(let i=0;i<1000;i++)botOptions.append(new Option('B'+String(i+1).padStart(4,'0'),String(i)));
  for(let i=1;i<100;i++)residents.append(new Option('H'+String(i+1).padStart(3,'0'),'human:'+i));
  bots.append(botOptions,residents);
  let defaultFor,selectedByPlayer=false;
  function render(){
    const active=sandbox.visiblePopulation,c=active.counts(),m=sandbox.mobile.counts(),wallet=sim.economy();
    if(!selectedByPlayer && active!==defaultFor && c.nearbyBots.length){
      bots.value=String(c.nearbyBots[0]);defaultFor=active;
    }
    const sales=sim.market();
    market.textContent=sales.trades+' local meal payments · '+sales.purchases+' funded plate purchases · '+sales.sites+' developed sites.'+
      (sales.last?' B'+String(sales.last.owner+1).padStart(4,'0')+' bought revision '+sales.last.revision+' at '+sales.last.site+'.':'');
    const isHuman=bots.value.startsWith('human:'),ordinal=Number(isHuman?bots.value.slice(6):bots.value);
    const b=!sandbox.online && !isHuman?sim.briefing(ordinal):null;
    const routes=active!==sim?'Shared routes':sandbox.online?'Local fallback routes':'Local routes';
    counts.textContent=routes+' · 100 human slots · this player + '+c.networkPeople+' network + '+c.localPeople+
      ' approximations. '+c.networkBots+' network bots + '+c.localBots+' local bots. Nearby approximation limit '+c.renderLimit+'.';
    scenario.textContent='Dev Spiral approach · '+m.duels+' similar-mass encounters · '+m.impacts+' heavier impacts'+
      (m.events.length?' · '+m.events.at(-1):'');
    ledger.textContent=(wallet.persistent?'Sandbox credits ':'Session-only sandbox credits ')+wallet.credits+
      ' · Creator-locked bounty '+wallet.locked+' · '+wallet.revealed+' confirmed assignments.';
    const s=wallet.survey;
    work.textContent=s?wallet.tasks+(wallet.tasks===1?' local route survey · ':' local route surveys · ')+s.from+' paid '+s.to+' one credit for '+s.plate+'.':'';
    if(s?.custody?.status==='delivered')work.textContent+=' Dire Custody receipt · '+s.custody.amount+' '+s.custody.unit+'.';
    const d=b?b.dining:active.residentDining(isHuman?'human':'bot',ordinal);
    hungerLabel.hidden=!d;
    if(d){
      hunger.value=d.hunger;hunger.textContent=d.hunger+' / 100';
      meal.textContent=bots.selectedOptions[0].text+' · '+d.activity+' · Hunger '+d.hunger+'/100 · '+d.mode+' · '+d.restaurant+' · '+d.food;
      recent.textContent=d.meals+(d.meals===1?' meal':' meals')+(d.recentFoods.length?' · Recently eaten: '+d.recentFoods.join(', '):'');
      if(d.hollowVisit){
        const v=d.hollowVisit;
        meal.textContent=bots.selectedOptions[0].text+' · '+v.phase;
        if(v.receipt)recent.textContent+=' · '+v.receipt.accepted+' accepted map moves · '+v.receipt.room;
      }
    }else{
      const visit=!isHuman&&active.newsVisit('sandbox-B'+String(ordinal+1).padStart(4,'0'));
      const location=visit?.phase==='reading'?'Reading the tectonic bulletin':visit?.phase==='visiting'?'Travelling to '+visit.title:
        visit?.phase==='arrived'?'Visiting '+visit.title:'Returning to the newsroom';
      meal.textContent=visit?location:'No dining record for this resident.';recent.textContent='';
    }
    if(sandbox.online)clue.textContent='Continue locally to investigate assignments.';
    else if(isHuman)clue.textContent='Select a bot to investigate its assignment.';
    else clue.textContent=b.owner?b.bot+' belongs to '+b.owner:[b.clue,b.trace,'Local fee '+b.fee+' · bounty 10 locked credits'].filter(Boolean).join(' · ');
    observe.disabled=!b || !sandbox.housing.canAdvance || b.recorded || !c.nearbyBots.includes(ordinal);
    guess.disabled=!b || !sandbox.housing.canAdvance || !!b.owner || wallet.credits<b.fee;
    humanLabel.hidden=isHuman || sandbox.online;
    receipts.replaceChildren(...wallet.receipts.map(t=>node('li','#'+t.n+' '+t.bot+' · '+t.event+' · '+t.credits+
      ' credits'+(t.locked?' · +'+t.locked+' locked':''))));
  }
  async function act(observation){
    status.textContent=await sim.transact(Number(bots.value),Number(human.value)-1,observation);render();
  }
  observe.type=guess.type=refresh.type='button';
  observe.onclick=()=>act(true);guess.onclick=()=>act(false);refresh.onclick=render;
  bots.onchange=()=>{selectedByPlayer=true;render();};
  root.append(counts,scenario,market,node('h3','Vector Traversal'),botLabel,hungerLabel,meal,recent,refresh,
    node('h3','Bot-Bot Mafia · Local register'),ledger,work,humanLabel,clue,observe,guess,status,receipts);
  let timer;
  // Refresh the selected actor while this panel is open. Stop on close or navigation.
  const dialog=()=>root.closest('dialog');
  const watch=()=>{
    if(!root.isConnected || !dialog()?.open)return;
    render();timer=setTimeout(watch,1000);
  };
  queueMicrotask(()=>{if(!root.isConnected || !dialog()?.open)return;
    timer=setTimeout(watch,1000);dialog().addEventListener('close',()=>clearTimeout(timer),{once:true});});
  render();return root;
}
