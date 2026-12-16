function element(tag,text) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  return node;
}

const role='Local player';
function formatHouseName(name,player) { return name===role?player:name; }

function standingRows(pack,name) {
  if (!pack) return [];
  const entries=[{name,rank:pack.rank,role:'Player'},
    ...pack.racers.map(p=>({name:p.name,rank:p.rank,role:'Packmate'})),
    ...pack.strawmen.map(p=>({name:p.name,rank:p.rank,role:p.band+' strawman'}))];
  return entries.sort((a,b)=>a.rank-b.rank).map(p=>'#'+p.rank+' '+p.name+' · '+p.role);
}

function replayText(result) {
  if (result.status==='plate-inputs') return 'The host is running this plate’s movement component from player inputs.';
  if (result.status==='pose-receipts') return result.count+' courtyard position reports matched the server. Latest sequence '+result.seq+'.';
  if (result.status==='verified') return 'Matched '+result.steps+' movement steps across '+result.checkpoints+' checkpoints.';
  if (result.status==='mismatch') return 'Movement differed from the server at tick '+result.tick+'.';
  if (result.status==='empty') return 'Move around the world, then run the audit again.';
  return 'Movement receipts are unavailable for this session.';
}

export function createWorldSessionPanel(world) {
  const root=element('section'), title=element('p'), standing=element('details');
  const order=element('ol'), ranking=element('summary','Race standings');
  order.style.listStyle='none';
  standing.append(ranking,order);
  const settings=element('div');
  const direct=element('section'),choices=element('div'),peerStatus=element('p'),whisper=element('form');
  direct.append(element('h3','Nearby players'),choices,peerStatus,whisper);
  const text=element('input'),send=element('button','Send whisper'),received=element('p');
  text.maxLength=500;text.setAttribute('aria-label','Spatial whisper');send.type='submit';
  whisper.append(element('p','The speaker visits the recipient, speaks within earshot, then returns.'),text,send);
  received.setAttribute('role','status');direct.append(received);
  whisper.onsubmit=async e=>{
    e.preventDefault();
    if(send.disabled)return;
    send.disabled=true;
    const message=text.value;
    try {if(await world.peerSession.whisper(message) && text.value===message)text.value='';}
    finally {send.disabled=false;}
  };
  let lastChoices='';
  function peerPanel(active,retrying){
    const p=world.peerSession?.state();
    direct.hidden=!active || !p?.available;
    if(direct.hidden)return;
    if(retrying){
      choices.hidden=whisper.hidden=true;
      peerStatus.textContent='Nearby player updates are paused while reconnecting.';
      return;
    }
    choices.hidden=false;
    const key=JSON.stringify([p.peers,p.links]);
    if(key!==lastChoices){
      lastChoices=key;choices.replaceChildren();
      const add=(label,op,id,kind)=>{const b=element('button',label);b.type='button';
        b.onclick=()=>world.peerSession.action(op,id,kind);choices.append(b);};
      for(const l of p.links){
        if(l.phase==='invited' && !l.initiator)add('Accept '+l.name+' · '+(l.kind==='race'?'Rat Race contact':'whisper'),'accept',l.id);
        add((l.phase==='invited'&&!l.initiator?'Decline ':'End ')+l.name,'close',l.id);
      }
      if(!p.links.length)for(const player of p.peers)for(const kind of player.kinds)
        add((kind==='race'?'Invite to peer race · ':'Whisper with ')+player.name,'invite',player.id,kind);
    }
    whisper.hidden=!p.canSpeak;
    const speech=p.lastWhisper?p.lastSpeaker+' · '+p.lastWhisper:'';
    if(received.textContent!==speech)received.textContent=speech;
    peerStatus.textContent=p.race?'Confirmed movement steps '+p.race.confirmed+' · confirmed contacts '+p.race.hits:
      p.note || (p.links.length ? (p.open ?
        (p.links.some(l=>l.kind==='visit' && l.initiator) && !p.canSpeak?'Connecting nearby listeners…':'Connected.') :
        'Waiting for peer connection.') :
        !p.spatial?'Spatial whispering is unavailable on this host.':p.peers.length?'':'No eligible players here.');
  }
  function setting(title,key,values) {
    const label=element('label',title+' '), select=element('select');
    for (const value of values) select.append(new Option(String(value),String(value)));
    select.addEventListener('change',()=>world.action(key+':'+select.value));
    label.append(select);settings.append(label);
    return select;
  }
  const gear=setting('Free-roam gear','gear',[1,2,3]),gravity=setting('Free-roam gravity','gravity',[1,5,10]);
  const audit=element('button','Audit free-roam movement'),result=element('p');
  audit.type='button';result.setAttribute('role','status');
  audit.addEventListener('click',()=>{result.textContent=replayText(world.audit());});
  settings.append(audit,result);
  const house=element('details'),owner=element('p'),access=element('p'),offer=element('p');
  const conduct=element('ul');
  house.append(element('summary','Jungle Skybox register'),owner,access,offer,conduct);
  root.append(title,standing,settings,direct,house);
  let previousRows='',previousConduct='',previousFrame,previousStatus;
  function render() {
    const status=world.status(),f=world.frame;
    peerPanel(status.mode==='live' && !!f,status.connection==='retrying');
    if (f===previousFrame && status===previousStatus) return;
    previousFrame=f;previousStatus=status;
    const name=status.name||'Player';
    const mode=status.mode, active=mode==='live' && !!f;
    settings.hidden=house.hidden=!active;
    standing.hidden=!active || !f.packRace;
    if (!active) {title.textContent=status.message || 'Session closed.';return;}
    const app=f.app;
    const profile={device:'Progress saved on this device.',tab:'Progress available in this tab.',
      unavailable:'Playing without a saved device profile.'}[status.profileStatus];
    title.textContent=[name,status.message===name+' · Online'?'Online':status.message,profile].filter(Boolean).join(' · ');
    audit.disabled=app.room!=='world';
    gear.disabled=gravity.disabled=audit.disabled || world.courtyardPose;
    audit.textContent=world.courtyardPose?'Check position receipts':'Audit free-roam movement';
    gear.value=String(app.practice?.gear??1);
    gravity.value=String(app.practice?.gravity??1);
    if (!standing.hidden) {
      const pack=f.packRace;
      ranking.textContent='Race standings · '+pack.band+' pack · '+pack.rank+' of '+pack.population;
      // Build the order on demand; frequent movement frames share one list.
      if (standing.open) {
        const rows=standingRows(pack,name), key=JSON.stringify(rows);
        if (key!==previousRows) {
          order.replaceChildren(...rows.map(row=>element('li',row)));
          previousRows=key;
        }
      }
    }
    const h=app.housing;
    house.hidden=!h;
    if (!h) return;
    const titleholder=formatHouseName(app.houseOwner,name);
    owner.textContent='Titleholder '+titleholder+' · '+(h.away?'Away on a mission':'Seat 1 in the next defense');
    const resident=h.residents?.includes(role), position=app.houseOwner===role?'Titleholder':resident?'Resident':'Visitor';
    access.textContent='Residents '+(h.residents||[]).map(n=>formatHouseName(n,name)).join(', ')+
      ' · '+position+' · Visits '+app.visits+' · Display uses '+h.uses+' · Reputation '+app.rep;
    offer.hidden=!h.offer;
    if (h.offer) offer.textContent='Pending deed transfer from '+formatHouseName(h.offer.from,name)+' to '+
      formatHouseName(h.offer.to,name)+'. The prior holder retains residency.';
    const rows=(h.history||[]).slice(-7).map(e=>[e.tick,e.action,e.detail]);
    const key=JSON.stringify(rows);
    if (key!==previousConduct) {
      conduct.replaceChildren(...rows.map(([tick,action,detail])=>element('li','Tick '+tick+' · '+action+' · '+detail)));
      previousConduct=key;
    }
  }
  standing.addEventListener('toggle',()=>{previousFrame=null;render();});
  render();
  // The dialog owns this view. Closing it ends refresh, including on touch.
  function refresh() {
    if (!root.isConnected || !root.closest('dialog[open]')) return;
    render();
    setTimeout(refresh,200);
  }
  setTimeout(refresh,200);
  return root;
}
