// Q03 takes place on the existing B0 yard plane. Positions below are room-local.
// The marked frame, recovered rack and cart stay separate from either actor's bike.
const yard = 'starter:B0';
const bench = {u: 0, v: 0}, queue = {u: 4, v: 2}, bay = {u: 3, v: -4};
const wheels = {u: -3, v: 4}, gate = {u: -6, v: 0};
const near = (a, b) => a && b && Math.hypot(a.u - b.u, a.v - b.v) <= 1.2;
const canHandle = v => v.room.id === yard && v.mode === 'on-foot' && v.resources.hp > 0;
const has = (s, actor, act) => s.history.some(r => r.actor === actor && r.act === act);
const lines = (...pairs) => pairs.map(([speaker, text]) => ({speaker, text}));
const point = p => ({u: p.u, v: p.v});

export function freshYard() {
  return {phase: 'queue', frame: point(queue), rack: null, cart: null,
    lio: point(bench), display: point(bench), held: null, rackFitter: null, finisher: null, history: []};
}

const labels = {
  meet: 'Speak to Lio about the folded straps', inspect: 'Inspect the chalked fork and rack joint',
  wheel: 'Wheel the marked frame', reserve: 'Set the marked frame inside the inspection line',
  load: 'Hang the yard weight on the rack', read: 'Read the mark under load',
  'read-later': 'Examine the slipped joint and the rack stop',
  'ask-cart': 'Offer to convert the rack to a handcart', 'ask-pieces': 'Offer to bring Lio the sound rack',
  detach: 'Unbolt the sound rack', lift: 'Pick up the rack', 'give-rack': 'Hand the rack to Lio',
  fit: 'Fit the rack to the yard’s wheeled base', push: 'Wheel the handcart to Lio',
  try: 'Hold the cart while Lio tries the handle', pin: 'Pin the handle where Lio marked it',
  deliver: 'Give Lio the completed handcart', invite: 'Ask Lio about the display frames',
  carry: 'Take the far end of a display frame', finish: 'Let Lio take the weight at the yard gate',
  rest: 'Set down what you are carrying', revisit: 'Ask Lio about the pieces she kept'
};

function actions(state, view) {
  const actor = view.actorID, p = view.avatar.position, phase = state.phase;
  if (!canHandle(view) || state.held && state.held.actor !== actor) return [];
  const result = [];
  const offer = (ok, id) => { if (ok) result.push(id); };
  const closeToLio = near(p, state.lio);
  const met = has(state, actor, 'meet'), inspected = has(state, actor, 'inspect');
  const witnessed = has(state, actor, 'read') || has(state, actor, 'read-later');
  if (state.held) {
    switch (state.held.item) {
      case 'frame': offer(near(p, bay), 'reserve'); break;
      case 'rack':
        offer(phase === 'rack-pieces' && closeToLio, 'give-rack');
        offer(phase === 'rack-cart' && near(p, wheels), 'fit');
        break;
      case 'cart': offer(closeToLio, 'try'); break;
      case 'display': offer(near(p, gate), 'finish'); break;
    }
    return [...result, 'rest'];
  }
  offer(!met && closeToLio, 'meet');
  offer(met && !inspected && near(p, state.frame) && ['queue','reserved'].includes(phase), 'inspect');
  offer(inspected && phase === 'queue' && near(p, state.frame), 'wheel');
  offer(inspected && phase === 'reserved' && near(p, state.frame), 'load');
  offer(phase === 'loaded' && near(p, state.frame), 'read');
  offer(phase === 'tested' && !witnessed && near(p, state.frame), 'read-later');
  offer(phase === 'tested' && met && witnessed && closeToLio, 'ask-cart');
  offer(phase === 'tested' && met && witnessed && closeToLio, 'ask-pieces');
  offer(['cart-agreed','pieces-agreed'].includes(phase) && near(p, state.frame), 'detach');
  offer(['rack-cart','rack-pieces'].includes(phase) && near(p, state.rack), 'lift');
  offer(phase === 'rough' && near(p, state.cart), 'push');
  offer(phase === 'tried' && near(p, state.cart) && closeToLio, 'pin');
  offer(phase === 'ready' && near(p, state.cart) && closeToLio, 'deliver');
  offer(phase === 'delivered' && !has(state, actor, 'invite') && closeToLio, 'invite');
  offer(phase === 'delivered' && has(state, actor, 'invite') && closeToLio && near(p, state.display), 'carry');
  offer(phase === 'pieces-returned' && !has(state, actor, 'revisit') && closeToLio, 'revisit');
  return result;
}

export function yardJournalRecords(state) {
  return state.history.map(({actor,act,sequence,lines})=>({
    actor,id:'yard:'+act,label:labels[act],revision:sequence,lines,plateId:yard
  }));
}

function interact(s, id, actor, p) {
  const hold = item => { s.held = {actor, item}; s[item] = point(p); };
  const drop = () => { s.held = null; };
  switch (id) {
    case 'meet':
      return s.phase === 'queue' ? lines(['OBSERVATION','Lio has folded two straps into a square. One keeps opening.'],
        ['LIO','They said you might get it out.'],['HERO','I can ask for a test.'],
        ['LIO','Should I keep these?'],['HERO','Keep them for now. I haven’t seen the joint.'])
        : lines(['HERO','Are those your frames?'],['LIO','Mine. I sell them down the row.']);
    case 'inspect':
      return lines(['OBSERVATION','The rack lifts. A line of old paint breaks at the joint below it. Someone has chalked the fork.'],
        ['ATTENDANT','Put it inside the inspection line. I’ll leave the weight there.']);
    case 'wheel': hold('frame'); return [];
    case 'reserve':
      drop(); s.phase = 'reserved';
      return lines(['ATTENDANT','That one?'],['HERO','The chalked fork. It needs a load test.'],
        ['OBSERVATION','The attendant crosses the chalk mark off the batch slip. The fork stays marked.']);
    case 'load':
      s.phase = 'loaded';
      return lines(['OBSERVATION','The yard weight comes to rest on the rack. The two halves of the paint line slide past each other.']);
    case 'read':
      s.phase = 'tested';
      return lines(['OBSERVATION','The lower joint has moved. The stop on the rack is still against its mark. You lift the weight off.'],
        ['ATTENDANT','The little wheeled base is mine. If she wants a cart, she can have it. The pins are with it.']);
    case 'read-later':
      return lines(['OBSERVATION','The weight is back on its hook. The paint is split at the fork, while the rack stop still meets its mark.']);
    case 'ask-cart':
    case 'ask-pieces': {
      s.phase = id === 'ask-cart' ? 'cart-agreed' : 'pieces-agreed';
      const result = lines(['HERO',has(s, actor, 'read') ? 'The test moved the joint.' : 'I checked the test marks. The joint slipped.'],
        ['LIO','Can I carry the frames on it?'],['HERO','Not on this frame.'],['LIO','Then tell me what I can keep.']);
      return result.concat(id === 'ask-cart'
        ? lines(['HERO','The rack held. Would a handcart help here?'],['LIO','For the display frames, yes. Let me try the handle before you finish it.'])
        : lines(['HERO','I can unbolt the rack and bring it here.'],['LIO','Leave the rack with me. I’ll decide about the rest.']));
    }
    case 'detach':
      s.phase = s.phase === 'cart-agreed' ? 'rack-cart' : 'rack-pieces'; hold('rack');
      return lines(['OBSERVATION','You lift the rack off its two bolts. The chalked fork stays inside the inspection line.']);
    case 'lift': hold('rack'); return [];
    case 'give-rack':
      drop(); s.phase = 'pieces-returned'; s.rack = point(s.lio);
      return lines(['HERO','These passed. The frame didn’t.'],['LIO','Leave the rack with me. I’ll decide about the rest.'],
        ['OBSERVATION','Lio loops the straps through the rack and sets it against her bench.']);
    case 'revisit':
      return lines(['HERO','Is that working for you?'],['LIO','I kept what I could use. The rest is still my decision.']);
    case 'fit':
      s.rackFitter = actor; s.phase = 'rough'; s.rack = null; drop(); s.cart = point(wheels);
      return lines(['OBSERVATION','You seat the rack on the yard’s two-wheel base and drive the mounting pins home. The handle still slides in its sleeve.']);
    case 'push': hold('cart'); return [];
    case 'try':
      drop(); s.phase = 'tried';
      return lines(['LIO','A little lower. I need the other hand for doors.'],
        ['OBSERVATION','She tips the empty rack onto its wheels, settles the handle in her palm, and marks the sleeve with her thumb.']);
    case 'pin':
      s.phase = 'ready'; s.finisher = actor;
      return lines(['OBSERVATION','You seat the last pin at Lio’s mark. When she leans on the handle, the rack stays level.']);
    case 'deliver':
      s.phase = 'delivered'; s.display = point(s.lio); s.cart = {u: s.cart.u-.7, v: s.cart.v};
      return lines(['OBSERVATION','Lio loads the display frames, tightens a strap and pulls the cart clear of the bench.'],
        ['LIO','This will do.'],['HERO','Try the turn as well.'],['LIO','I will. I have somewhere to take it.']);
    case 'invite':
      return (s.rackFitter === actor && s.finisher === actor
        ? lines(['OBSERVATION','You reach for the strap that Lio tied off-center.'],
          ['LIO','Leave that. I can get my thumb under it there.'])
        : lines(['HERO','Is that working for you?'],['LIO','Better on this floor. I don’t have to balance it while I load.']))
        .concat(lines(['LIO','Take the far end of this one, will you?']));
    case 'carry':
      hold('display'); s.lio = point(p);
      return has(s, actor, 'carry') ? [] : lines(['HERO','Where does it go?'],['LIO','Two doors down.'],
        ['HERO','That’s all?'],['LIO','That’s where I live.']);
    case 'finish':
      drop(); s.phase = 'at-gate';
      return lines(['OBSERVATION','At the yard gate Lio takes the weight. The other frames are still on her cart. Across the row the chalk is still on the old fork.'],
        ['LIO','I’ve got it from here.']);
    case 'rest': drop(); return [];
    default: throw Error('Unknown Tinwater yard action.');
  }
}

function directions(s, actor) {
  if (s.held?.actor === actor) return {
    frame: 'Wheel the frame inside the inspection line at (3, −4).',
    rack: s.phase === 'rack-cart' ? 'Carry the rack to the wheeled base at (−3, 4).' : 'Bring the rack to Lio at the bench.',
    cart: 'Wheel the cart to Lio at the bench so she can try the handle.',
    display: 'Walk to the yard gate at (−6, 0) with Lio, then let her take the weight.'
  }[s.held.item];
  if (s.held) return 'The other traveler is handling the load.';
  if (s.phase === 'queue') return !has(s, actor, 'meet') ? 'Speak to Lio at the parts bench (0, 0).' :
    'Walk to the chalked frame, inspect its joint and wheel it to the inspection line.';
  return {
    reserved: 'At the marked frame, inspect the joint and hang the yard weight on the rack.',
    loaded: 'At the loaded frame, compare the joint and the rack stop.',
    tested: 'Speak to Lio at (0, 0) about the test. A new visitor can read the marks at the line.',
    'cart-agreed': 'Unbolt the sound rack at the marked frame.', 'pieces-agreed': 'Unbolt the sound rack at the marked frame.',
    'rack-pieces': 'Bring the loose rack back to Lio.', 'rack-cart': 'Bring the loose rack to the wheeled base.',
    rough: 'Wheel the handcart to the parts bench for Lio.', tried: 'Pin the handle where Lio marked it.',
    ready: 'Give Lio the finished handcart.', delivered: 'Lio has a display frame for two people to carry.',
    'pieces-returned': 'Lio has the rack and straps. You can ask what she kept.',
    'at-gate': 'Lio took the frame at the yard gate. The handcart belongs to her.'
  }[s.phase];
}

// The rack remains one placement while attached, carried, or fitted to the cart.
// The parked base and the traveler’s own bike have separate owners and identities.
export function yardPlacements(data) {
  const delivered=['delivered','at-gate'].includes(data.phase);
  const rackShape=data.cart?'fitted':data.rack?'loose':'attached';
  const positions=[
    ['counter',bench],['fork',data.frame],['rack',data.rack??data.cart??data.frame,rackShape],
    ['cart',data.cart??wheels],['display',data.display],['stack',delivered?data.cart:bench],
    ['weight',data.phase==='loaded'?data.frame:bay],['line',bay],['sill',gate],['lio',data.lio]
  ];
  return positions.filter(([,p])=>p).map(([key,p,shape])=>({
    id:'tinwater-yard/'+key,plateId:yard,kind:key==='lio'?'avatar':'map',x:328+p.u,y:30+p.v,
    ...(shape?{shape}:{})
  }));
}

export function yardScene(state,player) {
  const actor={actorID:player.id,avatar:{position:{u:player.x-328,v:player.y-30}},room:{id:yard},mode:'on-foot',resources:player};
  const props={frame:state.frame,cart:state.cart,rack:state.rack,lio:state.lio,display:state.display,
    bench,bay,gate,wheels,phase:state.phase,carryingFrame:state.held?.item==='display'};
  return {props,guide:directions(state,player.id),actions:actions(state,actor).map(act=>({id:'yard:'+act,label:labels[act],act}))};
}

export function handleYardAction(state,act,actor,revision) {
  const dialogue=interact(state,act,actor.id,{u:actor.x-328,v:actor.y-30});
  if(dialogue.length)state.history.push({actor:actor.id,act,sequence:revision,lines:dialogue});
  return dialogue;
}

export function moveYardLoad(state,actor) {
  if(!state.held)return;
  const p={u:actor.x-328,v:actor.y-30};
  state[state.held.item]=p;
  if(state.held.item==='display')state.lio={...p};
}
