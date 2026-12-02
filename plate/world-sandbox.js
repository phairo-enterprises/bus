import {createSandboxPopulation} from './sandbox-population.js';
import {createMobilePlates} from './sandbox-plates.js';

export function createWorldSandbox(browser) {
  const population=createSandboxPopulation(browser);
  return {population,mobile:createMobilePlates(population,browser)};
}

export function sandboxPanel(sandbox){
  const node=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const root=node('section'),counts=node('p'),scenario=node('p'),ledger=node('p'),clue=node('p');
  const status=node('p'),work=node('p'),receipts=node('ol');status.setAttribute('role','status');
  const bots=node('select'),human=node('input'),observe=node('button','Record field observation'),
    guess=node('button','Investigate assignment'),refresh=node('button','Refresh local register');
  human.type='number';human.min='1';human.max='100';human.value='1';
  const botLabel=node('label','Bot '),humanLabel=node('label','Human number (1–100) ');
  botLabel.append(bots);humanLabel.append(human);
  const sim=sandbox.population;
  for(let i=0;i<1000;i++)bots.add(new Option('B'+String(i+1).padStart(4,'0'),i));
  const nearby=sim.counts().nearbyBots;if(nearby.length)bots.value=String(nearby[0]);
  function render(){
    const c=sim.counts(),m=sandbox.mobile.counts(),wallet=sim.economy(),b=sim.briefing(Number(bots.value));
    counts.textContent='100 human slots · this player + '+c.networkPeople+' network + '+c.localPeople+
      ' local approximations. '+c.networkBots+' network bots + '+c.localBots+' approximate bots. Nearby local limit '+c.renderLimit+'.';
    scenario.textContent='Dev Spiral approach · '+m.duels+' similar-mass encounters · '+m.impacts+' heavier impacts'+
      (m.events.length?' · '+m.events.at(-1):'');
    ledger.textContent=(wallet.persistent?'Sandbox credits ':'Session-only sandbox credits ')+wallet.credits+
      ' · Creator-locked bounty '+wallet.locked+' · '+wallet.revealed+' confirmed assignments.';
    const s=wallet.survey;
    work.textContent=s?wallet.tasks+' local route surveys · '+s.from+' paid '+s.to+' one credit for '+s.plate+'.':'';
    clue.textContent=b.owner?b.bot+' belongs to '+b.owner:[b.clue,b.trace,'Local fee '+b.fee+' · bounty 10 locked credits'].filter(Boolean).join(' · ');
    observe.disabled=b.recorded || !c.nearbyBots.includes(Number(bots.value));
    guess.disabled=!!b.owner || wallet.credits<b.fee;
    receipts.replaceChildren(...wallet.receipts.map(t=>node('li','#'+t.n+' '+t.bot+' · '+t.event+' · '+t.credits+
      ' credits'+(t.locked?' · +'+t.locked+' locked':''))));
  }
  async function act(observation){
    status.textContent=await sim.transact(Number(bots.value),Number(human.value)-1,observation);render();
  }
  observe.type=guess.type=refresh.type='button';
  observe.onclick=()=>act(true);guess.onclick=()=>act(false);refresh.onclick=render;bots.onchange=render;
  root.append(counts,scenario,node('h3','Bot-Bot Mafia'),ledger,work,botLabel,humanLabel,clue,observe,guess,refresh,status,receipts);
  render();return root;
}
