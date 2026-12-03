import {currentWorldHost} from './spacetime-world.js';
import {createCardPlatformer} from './card-platformer.js';
const localCardOrigin='http://127.0.0.1:3181';
export function cardTableOrigin(browser=globalThis) {
  const here=browser.location.origin;
  if(here!=='https://backupstrats.com')return here;
  const host=currentWorldHost(browser);
  if(!host)return here;
  // The Windows package serves game HTTP separately from its SpacetimeDB port.
  if(['http://127.0.0.1:3180','http://localhost:3180'].includes(host.server))return localCardOrigin;
  try {
    const target=new URL(host.server);
    if(target.protocol==='https:' && target.origin===host.server)return target.origin;
  } catch {}
  return here;
}
function element(tag,text) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  return node;
}
function button(label,action) {
  const node=element('button',label);
  node.type='button';node.onclick=action;
  return node;
}
const proper=value=>String(value??'').replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
const name=card=>card?.name??card?.cardId??card?.matchCardId??'—';
export function createCardTable(onExit) {
  const origin=cardTableOrigin();
  const remote=origin!==location.origin;
  const pendingKey='max.backup-strats.pending.v1'+(remote?':'+origin:'');
  let seatKey;
  if(remote){
    const key='max.cards.identity.v1:'+origin;
    try {seatKey=localStorage.getItem(key)||sessionStorage.getItem(key);} catch {}
    if(!/^[a-f0-9]{64}$/.test(seatKey)){
      seatKey=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
      try{localStorage.setItem(key,seatKey);}catch{try{sessionStorage.setItem(key,seatKey);}catch{}}
    }
  }
  const root=element('section'),status=element('p'),content=element('div');
  status.setAttribute('role','status');root.append(status,content,button('Return to courtyard',onExit));
  async function post(kind,body,visit){
    const response=await fetch(origin+'/api/cards/'+kind,{method:'POST',credentials:remote?'omit':'same-origin',cache:'no-store',
      redirect:'error',keepalive:kind==='leave'||kind==='smb-leave',headers:{'Content-Type':'application/json','X-Card-Visit':visit,
      ...(remote?{'X-Card-Player':seatKey}:{})},body:JSON.stringify(body)});
    if(!response.headers.get('content-type')?.includes('application/json'))throw Error('This host has no card-table service. Open the Windows World host or choose a shared host that serves Cards.');
    const reply=await response.json();
    if(!response.ok)throw Object.assign(Error(reply.error||'The card table is unavailable.'),{status:response.status,reason:reply.reason});
    return reply;
  }
  let active=false,busy=false,generation=0,timer=null,pending=null,view=null,visit=null,platformer=null;
  try {pending=JSON.parse(sessionStorage.getItem(pendingKey));} catch {}
  function savePending(value) {
    pending=value;
    try {if (value) sessionStorage.setItem(pendingKey,JSON.stringify(value));else sessionStorage.removeItem(pendingKey);} catch {}
  }
  function close() {
    if (!active) return;
    platformer?.close();platformer=null;
    active=false;generation++;clearTimeout(timer);void post('leave',{},visit).catch(()=>{});
  }
  function openPlatformer(historical){
    if(!active || platformer || pending)return;
    generation++;busy=false;clearTimeout(timer);
    platformer=createCardPlatformer({element,button,historical,post:(kind,body)=>post(kind,body,visit),onReturn:()=>{
      platformer.close();platformer=null;run('session');
    }});
    status.textContent='World 1-1';content.replaceChildren(platformer.root);platformer.start();
  }

  function render(table) {
    view=table;content.replaceChildren();
    if (!table.seat) {
      status.textContent='Two seats · prepared 86-card game';
      const label=element('label','Invitation code '), input=element('input');input.autocomplete='off';input.maxLength=16;label.append(input);
      const archive=element('details');archive.append(element('summary','Start from an original CARD / World 1-1 save'),
        button('Opening · CARD 1 / World 1-1 frame 28',()=>run('create',{checkpoint:'original-28'})),
        button('Continuation · CARD 3 / World 1-1 frame 32',()=>run('create',{checkpoint:'continued-32'})));
      content.append(button('Create a table',()=>run('create')),archive,element('hr'),label,
        button('Join table',()=>run('join',{invitation:input.value.trim()})));
      return;
    }
    const {seat,revision,view:game}=table;
    const phase=proper(game.phase), turn=game.activeSeatId?.toUpperCase();
    status.textContent='Seat '+seat.toUpperCase()+' · '+phase+' · r'+revision;
    if (table.invitation) {
      const invitation=element('p','Invite a second player on the same host with this code: ');
      invitation.append(element('code',table.invitation));content.append(invitation);
    }
    if (game.matchWinnerSeatId || game.gameResult?.winnerSeatId) content.append(element('p','Winner: seat '+(game.matchWinnerSeatId||game.gameResult.winnerSeatId).toUpperCase()));
    else if (turn) content.append(element('p',turn===seat.toUpperCase()?'Your turn.':'Seat '+turn+' is playing.'));
    for (const [label,cards] of [['Your hand',game.ownHand],['Your candidate hand',game.ownCandidate]]) {
      if (cards?.length) content.append(element('p',label+' · '+cards.map(name).join(', ')));
    }
    if (game.pendingDraw?.card) content.append(element('p','Draw · '+name(game.pendingDraw.card)));
    if (game.piles?.length) content.append(element('p',game.piles.map(pile=>proper(pile.pileId)+' · '+name(pile.lead)).join(' / ')));
    for (const reveal of game.publicOrderReveals??[]) content.append(element('p','Seat '+reveal.seatId.toUpperCase()+' revealed '+reveal.encountered.map(name).join(', ')));
    if (game.handCountsBySeat && game.deckCountsBySeat) content.append(element('p',
      ['a','b'].map(key=>key.toUpperCase()+' · '+game.handCountsBySeat[key]+' in hand / '+game.deckCountsBySeat[key]+' in deck').join('     ')));
    const controls=element('div');controls.className='hs-choices';
    for (const choice of table.choices) {
      const b=button(choice.label,()=>{
        const command={choiceId:choice.id,revision,requestId:crypto.randomUUID()};
        savePending({matchId:table.matchId,visit,command});run('select',command);
      });
      b.dataset.choiceId=choice.id;controls.append(b);
    }
    content.append(controls);
    if (table.unavailable.length) {
      const details=element('details');details.append(element('summary','Unavailable in this edition'));
      for (const label of table.unavailable) details.append(element('p',label));
      content.append(details);
    }
    content.append(button('Refresh table',()=>run('session')),
      button('Play or resume World 1-1',()=>openPlatformer(false)),
      button('Use original 28-frame opening on a new table',()=>openPlatformer(true)));
    const archive=element('details');archive.append(element('summary','Private replay archive'),
      element('p','Give the host this table ID to import or export its World 1-1 replay.'),element('code',table.matchId));
    content.append(archive);
  }
  function schedule() {
    clearTimeout(timer);
    if (active && !pending && view?.seat && view.view.phase!=='CHECK_WIN_TERMINAL') timer=setTimeout(()=>run('session',{},true),2600);
  }
  async function run(kind,body={},quiet=false) {
    if (!active || busy || platformer) return;
    clearTimeout(timer);busy=true;const when=generation, requestedVisit=visit;
    try {
      if (!quiet) for (const b of content.querySelectorAll('button')) b.disabled=true;
      let table=await post(kind,body,requestedVisit);
      if (when!==generation) return;
      if (kind==='select' && pending?.command.requestId===body.requestId) savePending(null);
      if (table.focused===false) throw Object.assign(Error('This card visit has ended. Return to the courtyard to enter again.'),{status:409,reason:'visit-ended'});
      if (['enter','session'].includes(kind) && pending) {
        if (table.matchId===pending.matchId) {
          try {
            const retry=await post('select',pending.command,pending.visit??requestedVisit);
            table=retry.focused===false?await post('session',{},requestedVisit):retry;
          } catch(error) {
            if (error.status!==409) throw error;
            table=await post('session',{},requestedVisit);
          }
        }
        if (when!==generation) return;
        savePending(null);
      }
      if (when!==generation) return;
      if (!quiet || view?.revision!==table.revision || view?.waiting!==table.waiting) render(table);
    } catch(error) {
      if (when!==generation) return;
      if ([400,401,403,409].includes(error.status)) savePending(null);
      status.textContent=error instanceof TypeError?'Could not reach the card-table host.':error.message;
      if (error.reason==='visit-ended') content.replaceChildren();
      else content.replaceChildren(button(pending?'Retry the same choice':'Reopen card table',()=>run(kind==='enter'?'enter':'session')));
      view=null;
    } finally {
      if (when===generation) {busy=false;schedule();}
    }
  }
  return {root,get open(){return active;},openCabinet(){
    if (active) return;
    generation++;active=true;busy=false;view=null;visit=crypto.randomUUID();
    status.textContent='Opening the card table…';content.replaceChildren();run('enter');
  },close};
}
