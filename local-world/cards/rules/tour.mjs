export default (()=>{
const base=((()=>{
const base=((()=>{
const base=((()=>{
const base=((()=>{
const cleanupBase=(
(()=>{
const B0=(()=>{
const ERROR = Object.freeze({
  INVALID_ENVELOPE: "INVALID_ENVELOPE",
  UNKNOWN_ACTION: "UNKNOWN_ACTION",
  ACTION_NOT_LEGAL: "ACTION_NOT_LEGAL",
  REVISION_MISMATCH: "REVISION_MISMATCH",
  DUPLICATE_ACTION: "DUPLICATE_ACTION",
  OPERATOR_EPOCH_STALE: "OPERATOR_EPOCH_STALE",
  HOST_LEASE_INVALID: "HOST_LEASE_INVALID",
  RULESET_UNAVAILABLE: "RULESET_UNAVAILABLE",
  RULE_PROFILE_MISMATCH: "RULE_PROFILE_MISMATCH",
  INVARIANT_FAILED: "INVARIANT_FAILED"
});

class ProtocolError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "ProtocolError";
    this.code = code;
    this.details = details;
  }
}

return Object.freeze({ERROR,ProtocolError});
})();
const B1=(()=>{
const {ERROR,ProtocolError}=B0;

function fail(name, details = {}) {
  throw new ProtocolError(ERROR.INVARIANT_FAILED, { name, ...details });
}

function assertBaseInvariants(state) {
  if (!Number.isSafeInteger(state.revision) || state.revision < 0) {
    fail("REVISION_NON_NEGATIVE_INTEGER");
  }
  if (!Number.isSafeInteger(state.logicalTime) || state.logicalTime < 0) {
    fail("LOGICAL_TIME_NON_NEGATIVE_INTEGER");
  }
  if (new Set(state.seatOrder).size !== state.seatOrder.length) {
    fail("SEAT_ORDER_UNIQUE");
  }
  for (const seatId of state.seatOrder) {
    if (!Object.hasOwn(state.seats, seatId) || !state.seats[seatId]) {
      fail("SEAT_ORDER_REFERENCE", { seatId });
    }
  }
  if (new Set(state.zoneOrder).size !== state.zoneOrder.length) {
    fail("ZONE_ORDER_UNIQUE");
  }
  const foundCards = new Set();
  for (const zoneId of state.zoneOrder) {
    if (!Object.hasOwn(state.zones, zoneId) || !state.zones[zoneId]) {
      fail("ZONE_ORDER_REFERENCE", { zoneId });
    }
    const zone = state.zones[zoneId];
    zone.cardIds.forEach((cardId, orderIndex) => {
      if (!Object.hasOwn(state.cards, cardId) || !state.cards[cardId]) {
        fail("ZONE_CARD_REFERENCE", { cardId });
      }
      const card = state.cards[cardId];
      if (foundCards.has(cardId)) {
        fail("CARD_IN_EXACTLY_ONE_ZONE", { cardId });
      }
      foundCards.add(cardId);
      if (card.zoneId !== zoneId || card.orderIndex !== orderIndex) {
        fail("CARD_ZONE_ORDER_AGREEMENT", { cardId });
      }
    });
  }
  if (foundCards.size !== Object.keys(state.cards).length) {
    fail("ALL_CARDS_IN_ZONE");
  }
}

return Object.freeze({assertBaseInvariants});
})();
const B2=(()=>{
const entries = [
 ['Beginning as Unity',1],['Division',1],['Core',2],['Dirt',2],['Fool',0],
 ['Priest',1],['Wizard',6],['Demon Queen',3],['Evil Emperor',3],['Comfy Chair',1],
 ['Lovers',1],['Chariot',2],['Strength',3],['Hermit',6],['Wheel of Fortune',6],
 ['Justice',6],['Sacrifice',0],['Death',6],['Balance',5],['Warlord',4],
 ['Tower',3],['Star',2],['Moon',2],['Sun',4],['Judgment',2],['World',3],
 ['Knight',4],['Commander',4],['Ace',6]
];
const NUMBERED_MANIFEST = Object.freeze(entries.map(([name,rank],i)=>Object.freeze({
 number:i+1,name,rank,effect:i===14?'WHEEL_CONTINUATION':null
})));
function numberedDefinition(card){
 if(card?.kind!=='NUMBERED'||!Number.isInteger(card.number))return null;
 const definition=NUMBERED_MANIFEST[card.number-1];
 return definition&&card.rank===definition.rank?definition:null;
}

return Object.freeze({NUMBERED_MANIFEST,numberedDefinition});
})();
const B3=(()=>{
const {NUMBERED_MANIFEST,numberedDefinition}=B2;
const {ProtocolError,ERROR}=B0;
const FULL_CORE_PROFILE='SINGLE_CORE_PREPARED_SIX_VARIANT_EXAMPLE_V1';
const variants=['VANILLA','POWER','PINNACLE'];
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function unsupported(reason){throw new ProtocolError('IMPLEMENTATION_UNAVAILABLE',{reason});}
const title=s=>s[0]+s.slice(1).toLowerCase();
function publicOpeningCard(card){const d=numberedDefinition(card);return {cardId:card.matchCardId,kind:card.kind,name:d?.name??card.name,number:d?.number??null,rank:d?.rank??null,suit:card.suit,variant:card.kind==='NUMBERED'?null:card.variant};}
function coreCards(seatId,suit){
 const raw=NUMBERED_MANIFEST.map(d=>({matchCardId:`${seatId}-n${d.number}`,kind:'NUMBERED',number:d.number,rank:d.rank,name:d.name,suit}));
 raw.push({matchCardId:`${seatId}-game-on`,kind:'GAME_ON',name:'Game On!!',variant:null,suit});
 for(const variant of variants)raw.push({matchCardId:`${seatId}-fusion-${variant.toLowerCase()}`,kind:'FUSION_LORD',name:`${title(variant)} Fusion Lord`,variant,suit});
 for(let i=1;i<=4;i++)raw.push({matchCardId:`${seatId}-seer-${i}`,kind:'SEER',name:'Seer',variant:null,suit});
 for(const kind of ['SPY','THIEF'])for(const variant of variants)raw.push({matchCardId:`${seatId}-${kind.toLowerCase()}-${variant.toLowerCase()}`,kind,name:`${title(variant)} ${title(kind)}`,variant,suit});
 return raw.map(card=>({...card,ownerSeatId:seatId}));
}
/** Validates one supported prepared example profile, not all legal game decks. */
function assertFullCoreProfile(s){
 const p=s.rules.opening.profile;if(p?.id!==FULL_CORE_PROFILE)unsupported('OPENING_PROFILE_UNIMPLEMENTED');
 inv(s.seatOrder.length===2,'TWO_PLAYER_OPENING_ONLY');inv(Object.keys(s.cards).length===86,'TWO_COMPLETE_43_CARD_CORES');
 for(const seat of s.seatOrder){
  const settings=p.seats?.[seat];inv(settings&&settings.agreed===true,'EXPLICIT_AGREED_DECK_AND_HAND');
  if(settings.preparation!=='AGREED_PREPARED'||settings.coreCount!==1||settings.baseHandSize!==5||settings.normalHandLimit!==7)unsupported('OPENING_CONFIGURATION_UNIMPLEMENTED');
  inv(typeof settings.primarySuit==='string'&&settings.primarySuit.length>0,'EXPLICIT_PRIMARY_SUIT');
  const owned=Object.values(s.cards).filter(card=>card.ownerSeatId===seat);inv(owned.length===43,'OWNED_COMPLETE_CORE');
  const numbered=owned.filter(card=>card.kind==='NUMBERED');inv(numbered.length===29,'FULL_29_NUMBERED_MANIFEST');
  inv(new Set(numbered.map(card=>card.number)).size===29&&numbered.every(card=>numberedDefinition(card)),'EXACT_NUMBER_RANK_MANIFEST');
  inv(numbered.every(card=>card.suit===settings.primarySuit),'NUMBERED_MAIN_SUIT');
  const byKind=kind=>owned.filter(card=>card.kind===kind);
  inv(byKind('GAME_ON').length===1&&byKind('FUSION_LORD').length===3&&byKind('SEER').length===4&&byKind('SPY').length+byKind('THIEF').length===6,'FULL_SPECIAL_ALLOTMENT');
  inv(byKind('GAME_ON').concat(byKind('FUSION_LORD')).every(card=>card.suit===settings.primarySuit),'CORE_SPECIAL_MAIN_SUIT');
  for(const kind of ['FUSION_LORD','SPY','THIEF'])if(byKind(kind).length!==3||variants.some(v=>byKind(kind).filter(card=>card.variant===v).length!==1))unsupported('SPECIAL_VARIANT_EXAMPLE_PROFILE_UNIMPLEMENTED');
  if(byKind('SEER').concat(byKind('SPY'),byKind('THIEF')).some(card=>card.suit!==settings.primarySuit))unsupported('CUSTOM_SPECIAL_SUIT_PROFILE_UNIMPLEMENTED');
  for(const kind of ['FUSION_LORD','SPY','THIEF'])inv(byKind(kind).every(card=>card.name===`${title(card.variant)} ${kind==='FUSION_LORD'?'Fusion Lord':title(kind)}`),'SPECIAL_NAME_VARIANT_IDENTITY');
  inv(byKind('SEER').every(card=>card.name==='Seer')&&byKind('GAME_ON').every(card=>card.name==='Game On!!'),'SPECIAL_NAME_IDENTITY');
  inv(byKind('SEER').concat(byKind('GAME_ON')).every(card=>card.variant===null),'NONVARIANT_SPECIAL_IDENTITY');
  inv(owned.every(card=>typeof card.name==='string'&&typeof card.suit==='string'&&card.matchCardId&&Object.hasOwn(s.cards,card.matchCardId)&&s.cards[card.matchCardId]===card),'CARD_PUBLIC_IDENTITY');
 }
}

return Object.freeze({FULL_CORE_PROFILE,publicOpeningCard,coreCards,assertFullCoreProfile});
})();
const B4=(()=>{
const {ERROR,ProtocolError}=B0;
const {assertBaseInvariants}=B1;
const {NUMBERED_MANIFEST,numberedDefinition}=B2;
const RULESET_ID='backup-strats-numbered-placement-slice';
const RULESET_VERSION='0.1.0-sourced-partial';
const NORMAL='NORMAL_ACTION',CONTINUATION='PLACEMENT_CONTINUATION_UNIMPLEMENTED';
const own=(o,k)=>o!=null&&Object.hasOwn(o,k);
const UNSUPPORTED=new Set(['WHEEL_CONTINUATION_UNIMPLEMENTED','CARD_IMPLEMENTATION_UNAVAILABLE','LEAD_IMPLEMENTATION_UNAVAILABLE']);
function fail(reason){throw new ProtocolError(UNSUPPORTED.has(reason)?'IMPLEMENTATION_UNAVAILABLE':ERROR.ACTION_NOT_LEGAL,{reason});}
function invariant(condition,name){if(!condition)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
/** Supplied established state only. This does not construct a legal starting game. */
function assertPlacementState(state){
 assertBaseInvariants(state);
 invariant(state.seatOrder.length===2,'TWO_PLAYER_SLICE_ONLY');
 invariant(state.seatOrder.includes(state.activeSeatId),'ACTIVE_SEAT_EXISTS');
 invariant([NORMAL,CONTINUATION].includes(state.phase),'SUPPORTED_SLICE_PHASE');
 invariant(state.result===null,'NONTERMINAL_SLICE_ONLY');
 const r=state.rules;
 invariant(r&&r.scope==='ESTABLISHED_NUMBERED_NORMAL_ACTION','EXPLICIT_SLICE_SCOPE');
 invariant(r.normalActionRemaining===(state.phase===NORMAL?1:0),'NORMAL_ACTION_BUDGET_PHASE');
 invariant(r.handZoneIdsBySeat&&r.eligiblePileIdsBySeat&&r.piles,'EXPLICIT_HANDS_AND_PILES');
 const usedZones=new Set();
 for(const seat of state.seatOrder){
  const zoneId=r.handZoneIdsBySeat[seat],zone=state.zones[zoneId];
  invariant(own(state.zones,zoneId)&&zone.zoneId===zoneId&&zone.kind==='HAND'&&zone.ownerSeatId===seat,'OWNED_HAND_ZONE');
  invariant(!usedZones.has(zoneId),'DISTINCT_HAND_ZONES');usedZones.add(zoneId);
  invariant(zone.cardIds.every(id=>state.cards[id].ownerSeatId===seat),'HAND_CARD_OWNERSHIP');
  const eligible=r.eligiblePileIdsBySeat[seat];
  invariant(Array.isArray(eligible)&&new Set(eligible).size===eligible.length&&eligible.every(id=>own(r.piles,id)),'EXPLICIT_ELIGIBLE_PILES');
 }
 for(const [pileId,pile] of Object.entries(r.piles)){
  const zone=state.zones[pile.zoneId];
  invariant(own(state.zones,pile.zoneId)&&zone.zoneId===pile.zoneId&&zone.kind==='PILE'&&!usedZones.has(pile.zoneId),'DISTINCT_PILE_ZONE');usedZones.add(pile.zoneId);
  invariant(['CENTRAL','PERSONAL'].includes(pile.kind),'SUPPORTED_PILE_KIND');
  invariant(pile.kind==='CENTRAL'?pile.ownerSeatId===null:state.seatOrder.includes(pile.ownerSeatId),'PILE_OWNER');
  invariant(['OPEN','GAME_ON_TOKEN_BLOCKED'].includes(pile.access),'EXPLICIT_PILE_ACCESS');
  invariant(zone.cardIds.length>0&&zone.cardIds.at(-1)===pile.leadCardId&&state.seatOrder.includes(pile.leadSeatId),'ESTABLISHED_SINGLE_LEAD');
  invariant(!!numberedDefinition(state.cards[pile.leadCardId])||(state.cards[pile.leadCardId]?.kind==='SEER'&&!!state.rules.establishedLocked),'NUMBERED_OR_HISTORY_SEER_ESTABLISHED_LEAD');
 }
 for(const [id,card] of Object.entries(state.cards)){
  invariant(card.matchCardId===id,'CARD_MAP_IDENTITY');
  invariant(state.seatOrder.includes(card.ownerSeatId),'CARD_OWNER_EXISTS');
  invariant(card.kind!=='NUMBERED'||!!numberedDefinition(card),'NUMBERED_MANIFEST_IDENTITY');
 }
}
function availability(state,seatId,payload){
 if(state.activeSeatId!==seatId)return 'NOT_ACTIVE_PLAYER';
 if(state.phase!==NORMAL||state.rules.normalActionRemaining!==1)return 'NORMAL_ACTION_UNAVAILABLE';
 if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).length!==2||!own(payload,'cardId')||!own(payload,'pileId')||typeof payload.cardId!=='string'||typeof payload.pileId!=='string')return 'EXACT_CARD_AND_PILE_REQUIRED';
 const {cardId,pileId}=payload,r=state.rules,card=own(state.cards,cardId)?state.cards[cardId]:null;
 const hand=state.zones[r.handZoneIdsBySeat[seatId]];
 if(!card||card.ownerSeatId!==seatId||card.zoneId!==hand.zoneId||!hand.cardIds.includes(cardId))return 'CARD_NOT_IN_OWN_HAND';
 if(!r.eligiblePileIdsBySeat[seatId].includes(pileId)||!own(r.piles,pileId))return 'PILE_NOT_ELIGIBLE';
 const pile=r.piles[pileId];
 if(pile.access!=='OPEN')return 'PILE_BLOCKED';
 const definition=numberedDefinition(card),lead=numberedDefinition(state.cards[pile.leadCardId]);
 if(!definition)return 'CARD_IMPLEMENTATION_UNAVAILABLE';
 if(!lead)return 'LEAD_IMPLEMENTATION_UNAVAILABLE';
 if(!(Math.abs(definition.number-lead.number)<=1||definition.rank===lead.rank))return 'INCOMPATIBLE_PILE';
 if(definition.effect)return 'WHEEL_CONTINUATION_UNIMPLEMENTED';
 return null;
}
function playNumbered(state,action){
 assertPlacementState(state);
 const reason=availability(state,action.seatId,action.payload);if(reason)fail(reason);
 const {cardId,pileId}=action.payload,next=structuredClone(state),pile=next.rules.piles[pileId];
 const from=next.zones[next.cards[cardId].zoneId],to=next.zones[pile.zoneId];
 from.cardIds.splice(from.cardIds.indexOf(cardId),1);to.cardIds.push(cardId);
 for(const zone of [from,to])zone.cardIds.forEach((id,index)=>{next.cards[id].zoneId=zone.zoneId;next.cards[id].orderIndex=index;});
 pile.leadCardId=cardId;pile.leadSeatId=action.seatId;
 next.rules.normalActionRemaining=0;next.phase=CONTINUATION;
 return {state:next,events:[{type:'NUMBERED_PLACED',payload:{cardId,pileId,seatId:action.seatId,priorLeadCardId:state.rules.piles[pileId].leadCardId,nextPhase:CONTINUATION}}]};
}
function authorizedAudience(state,actor,binding){return actor&&binding&&state.seatOrder.includes(actor.seatId)&&binding.seatId===actor.seatId;}
function enumerate({state,actor,binding},unsupported){
 assertPlacementState(state);
 if(!authorizedAudience(state,actor,binding))return [];
 if(state.activeSeatId!==actor.seatId||state.phase!==NORMAL)return [];
 const results=[];
 for(const cardId of state.zones[state.rules.handZoneIdsBySeat[actor.seatId]].cardIds){
  for(const pileId of state.rules.eligiblePileIdsBySeat[actor.seatId]){
   const payload={cardId,pileId},reason=availability(state,actor.seatId,payload);
   if(unsupported?!['WHEEL_CONTINUATION_UNIMPLEMENTED','LEAD_IMPLEMENTATION_UNAVAILABLE'].includes(reason):reason!==null)continue;
   const definition=numberedDefinition(state.cards[cardId]);
   const choice={id:JSON.stringify(['PLAY_NUMBERED',cardId,pileId]),label:`Play ${definition.name} (#${definition.number}, rank ${definition.rank}) on ${pileId}`,type:'PLAY_NUMBERED',payload};
   results.push(unsupported?{...choice,reason}:choice);
  }
 }
 return results;
}
const numberedPlacementRuleset=Object.freeze({
 id:RULESET_ID,version:RULESET_VERSION,
 actions:Object.freeze({PLAY_NUMBERED:playNumbered}),assertInvariants:assertPlacementState,
 deriveFacts:({events})=>events.map(e=>({type:e.type,...e.payload})),
 choicesForState:args=>enumerate(args,false),
 unimplementedForState:args=>{
  const list=enumerate(args,true);
  if(authorizedAudience(args.state,args.actor,args.binding)&&args.state.phase===CONTINUATION)list.push({id:'placement-continuation',label:'Continue after numbered placement',type:'RESOLVE_PLACEMENT_CONTINUATION',payload:{},reason:'DRAW_INTERRUPT_END_CONTINUATION_UNIMPLEMENTED'});
  return list;
 },
 publicViewForState:({state,actor,binding})=>{
  assertPlacementState(state);if(!authorizedAudience(state,actor,binding))throw new Error('Actor audience required');
  const publicCard=id=>{const c=state.cards[id],d=numberedDefinition(c);return {cardId:id,kind:c.kind,number:d?.number??null,rank:d?.rank??null,name:d?.name??c.name??null,suit:c.suit??null,ownerSeatId:c.ownerSeatId};};
  return {revision:state.revision,scope:'PARTIAL_NUMBERED_PLACEMENT',phase:state.phase,activeSeatId:state.activeSeatId,normalActionRemaining:state.rules.normalActionRemaining,
   ownHand:state.zones[state.rules.handZoneIdsBySeat[actor.seatId]].cardIds.map(publicCard),
   piles:Object.entries(state.rules.piles).map(([pileId,p])=>({pileId,leadSeatId:p.leadSeatId,lead:publicCard(p.leadCardId),access:p.access})),
   continuationImplemented:false};
 }
});

return Object.freeze({RULESET_ID,RULESET_VERSION,assertPlacementState,numberedPlacementRuleset,NUMBERED_MANIFEST});
})();
const B5=(()=>{
const {numberedPlacementRuleset:base,assertPlacementState}=B4;
const {numberedDefinition}=B2;
const {ERROR,ProtocolError}=B0;
const CONTINUATION_RULESET_ID='backup-strats-normal-turn-slice';
const CONTINUATION_RULESET_VERSION='0.2.0-sourced-partial';
const SPECIAL_KINDS=['GAME_ON','SEER','SPY','THIEF','FUSION_LORD','TOTAL_FUSION_LORD'];
const PHASES=['NORMAL_ACTION','BONUS_DRAW_CHOICE','DRAW_PENDING','END_READY','NEXT_TURN_UNIMPLEMENTED'];
const normalized=s=>({...s,phase:s.phase==='NORMAL_ACTION'?'NORMAL_ACTION':'PLACEMENT_CONTINUATION_UNIMPLEMENTED'});
const c=s=>s.rules.continuation;
function fail(reason){throw new ProtocolError(reason.endsWith('_UNIMPLEMENTED')?'IMPLEMENTATION_UNAVAILABLE':ERROR.ACTION_NOT_LEGAL,{reason});}
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
const hand=(s,seat=s.activeSeatId)=>s.zones[s.rules.handZoneIdsBySeat[seat]];
const deck=(s,seat=s.activeSeatId)=>s.zones[c(s).deckZoneIdsBySeat[seat]];
const pending=s=>s.zones[c(s).pendingDrawZoneId];
const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;
function assertNormalContinuationState(s){
 inv(s.lifecycle==='ACTIVE','ESTABLISHED_ACTIVE_MATCH');
 inv(PHASES.includes(s.phase),'SUPPORTED_NORMAL_CONTINUATION_PHASE');assertPlacementState(normalized(s));
 for(const card of Object.values(s.cards))if(card.kind!=='NUMBERED')inv(SPECIAL_KINDS.includes(card.kind)&&typeof card.name==='string'&&card.name.length>0&&typeof card.suit==='string'&&(card.variant===null||typeof card.variant==='string'),'SUPPORTED_SPECIAL_PUBLIC_IDENTITY');
 const q=c(s);inv(q&&q.deckZoneIdsBySeat&&q.effectiveHandLimitsBySeat,'EXPLICIT_CONTINUATION_PROFILE');
 inv(Number.isSafeInteger(q.turnNumber)&&q.turnNumber>0,'TURN_NUMBER');
 inv(Array.isArray(q.obligations)&&q.obligations.every(o=>o&&typeof o.kind==='string'),'EXPLICIT_OBLIGATION_INVENTORY');
 inv(Array.isArray(q.tokens)&&q.tokens.every(t=>t&&typeof t.kind==='string'&&typeof t.id==='string'),'EXPLICIT_TOKEN_INVENTORY');
 const used=new Set([...Object.values(s.rules.handZoneIdsBySeat),...Object.values(s.rules.piles).map(p=>p.zoneId)]);
 for(const seat of s.seatOrder){const z=deck(s,seat);inv(z&&z.kind==='DECK'&&z.zoneId===q.deckZoneIdsBySeat[seat]&&z.ownerSeatId===seat&&!used.has(z.zoneId),'DISTINCT_OWNED_DECK');used.add(z.zoneId);inv(Number.isSafeInteger(q.effectiveHandLimitsBySeat[seat])&&q.effectiveHandLimitsBySeat[seat]>0,'EXPLICIT_EFFECTIVE_HAND_CAP');}
 const z=pending(s);inv(z&&z.kind==='PENDING_DRAW'&&z.zoneId===q.pendingDrawZoneId&&!used.has(z.zoneId),'EXCLUSIVE_DRAW_ZONE');
 inv(q.bonusDrawRemaining===(s.phase==='BONUS_DRAW_CHOICE'?1:0),'ONE_EARNED_BONUS_CHOICE');
 if(s.phase==='DRAW_PENDING'){
  inv(q.pendingDraw&&q.pendingDraw.seatId===s.activeSeatId&&q.pendingDraw.stage==='BONUS'&&q.pendingDraw.deckZoneId===deck(s).zoneId,'DRAW_CONTEXT');
  inv(z.cardIds.length===1&&z.cardIds[0]===q.pendingDraw.cardId&&s.cards[q.pendingDraw.cardId].ownerSeatId===s.activeSeatId,'ONE_SAME_PENDING_CARD');
 }else inv(q.pendingDraw===null&&z.cardIds.length===0,'NO_ORPHAN_PENDING_DRAW');
}
function gate(s,a){assertNormalContinuationState(s);if(a.seatId!==s.activeSeatId)fail('NOT_ACTIVE_PLAYER');if(c(s).obligations.length)fail('CONTEXT_CONTINUATION_UNIMPLEMENTED');if(s.phase==='NEXT_TURN_UNIMPLEMENTED')fail('NEXT_TURN_UNIMPLEMENTED');}
function exact(payload,keys=[]){return payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.keys(payload).length===keys.length&&keys.every(k=>Object.hasOwn(payload,k));}
function event(state,type,payload={}){return {state,events:[{type,payload}]};}
function move(s,id,from,to,front=false){from.cardIds.splice(from.cardIds.indexOf(id),1);front?to.cardIds.unshift(id):to.cardIds.push(id);for(const z of [from,to])z.cardIds.forEach((cid,index)=>{s.cards[cid].zoneId=z.zoneId;s.cards[cid].orderIndex=index;});}
function drawReason(s){if(hand(s).cardIds.length>=c(s).effectiveHandLimitsBySeat[s.activeSeatId])return 'CAPPED_DRAW_UNIMPLEMENTED';if(!deck(s).cardIds.length)return 'EMPTY_POST_ACTION_DRAW_UNIMPLEMENTED';return null;}
function handCleanupPending(s){return hand(s).cardIds.filter(id=>s.cards[id].kind==='FUSION_LORD').length>1;}
function expiryPending(s){return c(s).tokens.some(t=>!['FUSION','GAME_ON'].includes(t.kind));}
function emptyAction(s,a){gate(s,a);if(!exact(a.payload))fail('EMPTY_PAYLOAD_REQUIRED');}
function play(s,a){gate(s,a);if(s.phase==='DRAW_PENDING')fail('DRAW_RESOLUTION_REQUIRED');if(s.phase!=='NORMAL_ACTION')fail('NORMAL_ACTION_UNAVAILABLE');const r=base.actions.PLAY_NUMBERED(s,a);r.state.phase='BONUS_DRAW_CHOICE';c(r.state).bonusDrawRemaining=1;r.events[0].payload.nextPhase='BONUS_DRAW_CHOICE';r.events.push({type:'BONUS_DRAW_EARNED',payload:{seatId:a.seatId,count:1,optional:true}});return r;}
function draw(s,a){emptyAction(s,a);if(s.phase==='DRAW_PENDING')fail('DRAW_RESOLUTION_REQUIRED');if(s.phase!=='BONUS_DRAW_CHOICE')fail('NO_BONUS_DRAW_AVAILABLE');const reason=drawReason(s);if(reason)fail(reason);const n=structuredClone(s),q=c(n),id=deck(n).cardIds[0];if(n.cards[id].ownerSeatId!==a.seatId)fail('DRAW_CARD_NOT_OWNED');move(n,id,deck(n),pending(n));q.bonusDrawRemaining=0;q.pendingDraw={cardId:id,seatId:a.seatId,deckZoneId:deck(n).zoneId,stage:'BONUS'};n.phase='DRAW_PENDING';return event(n,'BONUS_DRAW_VIEWED',{seatId:a.seatId,cardId:id});}
function decline(s,a){emptyAction(s,a);if(s.phase==='DRAW_PENDING')fail('DRAW_RESOLUTION_REQUIRED');if(s.phase!=='BONUS_DRAW_CHOICE')fail('NO_BONUS_DRAW_AVAILABLE');const n=structuredClone(s);c(n).bonusDrawRemaining=0;n.phase='END_READY';return event(n,'BONUS_DRAW_DECLINED',{seatId:a.seatId});}
function resolve(s,a,keep){gate(s,a);if(s.phase!=='DRAW_PENDING')fail('NO_PENDING_DRAW');if(!exact(a.payload,['cardId'])||a.payload.cardId!==c(s).pendingDraw.cardId)fail('PENDING_CARD_ID_MISMATCH');if(keep&&hand(s).cardIds.length>=c(s).effectiveHandLimitsBySeat[a.seatId])fail('CAPPED_DRAW_UNIMPLEMENTED');const n=structuredClone(s),id=a.payload.cardId;move(n,id,pending(n),keep?hand(n):deck(n),!keep);c(n).pendingDraw=null;n.phase='END_READY';return event(n,keep?'BONUS_DRAW_KEPT':'BONUS_DRAW_RETURNED',{seatId:a.seatId,cardId:id});}
function end(s,a){emptyAction(s,a);if(s.phase==='DRAW_PENDING')fail('DRAW_RESOLUTION_REQUIRED');if(s.phase==='BONUS_DRAW_CHOICE')fail('BONUS_CHOICE_UNRESOLVED');if(s.phase!=='END_READY')fail('TURN_NOT_END_READY');if(handCleanupPending(s))fail('EXCESS_FUSION_CLEANUP_UNIMPLEMENTED');if(expiryPending(s))fail('TOKEN_EXPIRY_UNIMPLEMENTED');const n=structuredClone(s),i=n.seatOrder.indexOf(n.activeSeatId);n.activeSeatId=n.seatOrder[(i+1)%n.seatOrder.length];c(n).turnNumber++;n.phase='NEXT_TURN_UNIMPLEMENTED';return event(n,'TURN_ENDED',{seatId:a.seatId,nextSeatId:n.activeSeatId});}
function unsupportedPlay(s,a){gate(s,a);if(s.phase!=='DRAW_PENDING')fail('NO_PENDING_DRAW');fail('IMMEDIATE_DRAWN_PLAY_UNIMPLEMENTED');}
const choice=(type,label,payload={})=>({id:JSON.stringify([type,payload]),label,type,payload});
function lists(args){const {state:s,actor}=args;assertNormalContinuationState(s);const choices=[],unimplemented=[];
 if(!audience(args)||actor.seatId!==s.activeSeatId)return {choices,unimplemented};
 const missing=(type,label,reason,payload={})=>unimplemented.push({...choice(type,label,payload),reason});
 if(c(s).obligations.length){missing('RESOLVE_CONTEXT','Resolve pending effect, Check or cleanup','CONTEXT_CONTINUATION_UNIMPLEMENTED');return {choices,unimplemented};}
 if(s.phase==='NORMAL_ACTION')return {choices:base.choicesForState(args),unimplemented:base.unimplementedForState(args)};
 if(s.phase==='BONUS_DRAW_CHOICE'){choices.push(choice('DECLINE_BONUS','Decline earned bonus draw'));const reason=drawReason(s);if(reason)missing('DRAW_BONUS','Attempt earned bonus draw',reason);else choices.push(choice('DRAW_BONUS','View one top card for earned bonus draw'));}
 if(s.phase==='DRAW_PENDING'){const payload={cardId:c(s).pendingDraw.cardId};if(hand(s).cardIds.length<c(s).effectiveHandLimitsBySeat[actor.seatId])choices.push(choice('KEEP_DRAWN','Keep viewed card',payload));else missing('KEEP_DRAWN','Keep viewed card','CAPPED_DRAW_UNIMPLEMENTED',payload);choices.push(choice('RETURN_DRAWN','Return same viewed card to deck top',payload));missing('PLAY_DRAWN','Play viewed card immediately','IMMEDIATE_DRAWN_PLAY_UNIMPLEMENTED',payload);}
 if(s.phase==='END_READY'){if(handCleanupPending(s))missing('END_TURN','Resolve excess ordinary Fusion cleanup','EXCESS_FUSION_CLEANUP_UNIMPLEMENTED');else if(expiryPending(s))missing('END_TURN','End turn after token cleanup','TOKEN_EXPIRY_UNIMPLEMENTED');else choices.push(choice('END_TURN','Explicitly end turn'));}
 if(s.phase==='NEXT_TURN_UNIMPLEMENTED')missing('BEGIN_TURN','Resolve next turn beginning, Check and available actions','NEXT_TURN_UNIMPLEMENTED');
 return {choices,unimplemented};
}
const normalContinuationRuleset=Object.freeze({id:CONTINUATION_RULESET_ID,version:CONTINUATION_RULESET_VERSION,
 actions:Object.freeze({PLAY_NUMBERED:play,DRAW_BONUS:draw,DECLINE_BONUS:decline,KEEP_DRAWN:(s,a)=>resolve(s,a,true),RETURN_DRAWN:(s,a)=>resolve(s,a,false),END_TURN:end,PLAY_DRAWN:unsupportedPlay}),
 assertInvariants:assertNormalContinuationState,deriveFacts:base.deriveFacts,
 choicesForState:args=>lists(args).choices,unimplementedForState:args=>lists(args).unimplemented,
 publicViewForState:args=>{
  assertNormalContinuationState(args.state);const s=args.state,v=base.publicViewForState({...args,state:normalized(s)});
  const identify=id=>{const card=s.cards[id],d=numberedDefinition(card);return {cardId:id,kind:card.kind,name:d?.name??card.name,suit:card.suit??null,variant:d?null:card.variant,number:d?.number??null,rank:d?.rank??null};};
  return {...v,scope:'PARTIAL_NORMAL_TURN_CONTINUATION',phase:s.phase,turnNumber:c(s).turnNumber,bonusDrawRemaining:c(s).bonusDrawRemaining,
   ownHand:hand(s,args.actor.seatId).cardIds.map(identify),
   pendingDraw:c(s).pendingDraw?.seatId===args.actor.seatId?{...identify(c(s).pendingDraw.cardId),stage:'BONUS'}:null,
   continuationImplemented:false,implementationScope:'PARTIAL'};
 }
});

return Object.freeze({CONTINUATION_RULESET_ID,CONTINUATION_RULESET_VERSION,assertNormalContinuationState,normalContinuationRuleset});
})();
const B6=(()=>{
const {normalContinuationRuleset:normal,assertNormalContinuationState}=B5;
const {ProtocolError,ERROR}=B0;
const CHECK_RULESET_ID='backup-strats-check-win-slice';
const CHECK_RULESET_VERSION='0.3.0-sourced-partial';
const PHASES=['NORMAL_ACTION','TURN_START','BONUS_DRAW_CHOICE','DRAW_PENDING','END_READY','CHECK_WIN_TERMINAL','NEXT_GAME_SETUP_UNIMPLEMENTED'];
const terminal=s=>['CHECK_WIN_TERMINAL','NEXT_GAME_SETUP_UNIMPLEMENTED'].includes(s.phase);
const q=s=>s.rules.check,c=s=>s.rules.continuation;
const hand=(s,seat=s.activeSeatId)=>s.zones[s.rules.handZoneIdsBySeat[seat]];
const due=(s,seat=s.activeSeatId)=>q(s).intentsBySeat[seat]?.status==='PENDING'&&q(s).ownTurnsBySeat[seat]===q(s).intentsBySeat[seat].declaredOwnTurn+1;
function fail(reason){throw new ProtocolError(reason.endsWith('_UNIMPLEMENTED')?'IMPLEMENTATION_UNAVAILABLE':ERROR.ACTION_NOT_LEGAL,{reason});}
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function asNormal(s,phase=s.phase){const n=structuredClone(s);n.phase=phase==='TURN_START'?'NORMAL_ACTION':terminal(s)?'END_READY':phase;n.lifecycle='ACTIVE';n.result=null;n.rules.normalActionRemaining=n.phase==='NORMAL_ACTION'?1:0;c(n).bonusDrawRemaining=n.phase==='BONUS_DRAW_CHOICE'?1:0;if(c(n).pendingDraw)c(n).pendingDraw.stage='BONUS';return n;}
function assertCheckState(s){
 inv(PHASES.includes(s.phase),'SUPPORTED_CHECK_PHASE');assertNormalContinuationState(asNormal(s));
 const x=q(s);inv(x&&typeof x.gameId==='string'&&x.gameId.length>0,'EXPLICIT_GAME_ID');
 inv(Number.isSafeInteger(x.gameWinTarget)&&x.gameWinTarget>0,'CONFIGURED_GAME_WIN_TARGET');
 inv(typeof x.firstGameplayActionTaken==='boolean'&&typeof x.effectResponseClear==='boolean'&&Array.isArray(x.controlledCardIds),'EXPLICIT_FIRST_ACTION_AND_CONTEXT');
 inv(x.controlledCardIds.every(id=>Object.hasOwn(s.cards,id)),'CONTROLLED_CARD_REFERENCES');
 inv(s.rules.normalActionRemaining===((['NORMAL_ACTION','TURN_START'].includes(s.phase)||(s.phase==='DRAW_PENDING'&&c(s).pendingDraw?.stage==='BEGINNING'))?1:0),'CHECK_PHASE_NORMAL_BUDGET');
 inv(c(s).bonusDrawRemaining===(s.phase==='BONUS_DRAW_CHOICE'?1:0),'CHECK_PHASE_BONUS_BUDGET');
 inv(s.phase!=='DRAW_PENDING'||['BEGINNING','BONUS'].includes(c(s).pendingDraw?.stage),'EXPLICIT_DRAW_STAGE');
 for(const seat of s.seatOrder){
  for(const field of ['ownTurnsBySeat','gameWinsBySeat','gameLossesBySeat'])inv(x[field]&&Number.isSafeInteger(x[field][seat])&&x[field][seat]>=0,'EXPLICIT_SEAT_COUNTERS');
  inv(x.intentsBySeat&&Object.hasOwn(x.intentsBySeat,seat),'EXPLICIT_CHECK_MARKERS');const intent=x.intentsBySeat[seat];
  if(intent)inv(intent.gameId===x.gameId&&intent.seatId===seat&&Number.isSafeInteger(intent.declaredOwnTurn)&&intent.declaredOwnTurn>=0&&intent.declaredOwnTurn<=x.ownTurnsBySeat[seat]&&typeof intent.intendedCardId==='string'&&Object.hasOwn(s.cards,intent.intendedCardId)&&['PENDING','CANCELLED','WON'].includes(intent.status),'CHECK_INTENT_IDENTITY');
 }
 inv(x.ownTurnsBySeat[s.activeSeatId]>=1,'ACTIVE_OWN_TURN_ORDINAL');
 inv(x.matchWinnerSeatId===null||s.seatOrder.includes(x.matchWinnerSeatId),'MATCH_WINNER_REFERENCE');
 inv(terminal(s)?x.gameResult?.type==='GAME_WIN'&&s.seatOrder.includes(x.gameResult.winnerSeatId)&&s.result!==null:s.lifecycle==='ACTIVE'&&s.result===null&&x.gameResult===null&&x.matchWinnerSeatId===null,'GAME_RESULT_PHASE');
}
function gate(s,a){assertCheckState(s);if(terminal(s))fail(s.phase==='NEXT_GAME_SETUP_UNIMPLEMENTED'?'NEXT_GAME_SETUP_UNIMPLEMENTED':'GAME_ALREADY_WON');if(a.seatId!==s.activeSeatId)fail('NOT_ACTIVE_PLAYER');if(!q(s).effectResponseClear||q(s).controlledCardIds.length)fail('CHECK_CONTEXT_UNIMPLEMENTED');if(c(s).obligations.length)fail('CONTEXT_CONTINUATION_UNIMPLEMENTED');}
const empty=p=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===0;
function cancelIfDue(before,next,reason){if(due(before)){q(next).intentsBySeat[before.activeSeatId]={...q(before).intentsBySeat[before.activeSeatId],status:'CANCELLED',reason};}}
function declare(s,a){gate(s,a);if(!empty(a.payload))fail('EMPTY_PAYLOAD_REQUIRED');if(!['NORMAL_ACTION','TURN_START','BONUS_DRAW_CHOICE','END_READY'].includes(s.phase))fail('CHECK_DECLARATION_WINDOW_UNAVAILABLE');if(q(s).intentsBySeat[a.seatId]?.status==='PENDING')fail('CHECK_ALREADY_PENDING');if(hand(s).cardIds.length!==1)fail('CHECK_REQUIRES_EXACTLY_ONE');const n=structuredClone(s),id=hand(n).cardIds[0];q(n).intentsBySeat[a.seatId]={gameId:q(n).gameId,seatId:a.seatId,declaredOwnTurn:q(n).ownTurnsBySeat[a.seatId],intendedCardId:id,status:'PENDING'};return {state:n,events:[{type:'CHECK_DECLARED',payload:{seatId:a.seatId,gameId:q(n).gameId}}]};}
function play(s,a){gate(s,a);const r=normal.actions.PLAY_NUMBERED(asNormal(s),a),n=r.state,seat=a.seatId,intent=q(s).intentsBySeat[seat];
 const wins=due(s)&&!q(s).firstGameplayActionTaken&&intent.intendedCardId===a.payload.cardId&&hand(n).cardIds.length===0;
 q(n).firstGameplayActionTaken=true;
 if(wins){q(n).intentsBySeat[seat]={...intent,status:'WON'};q(n).gameWinsBySeat[seat]++;q(n).gameResult={type:'GAME_WIN',gameId:q(n).gameId,winnerSeatId:seat};const match=q(n).gameWinsBySeat[seat]>=q(n).gameWinTarget;q(n).matchWinnerSeatId=match?seat:null;n.phase=match?'CHECK_WIN_TERMINAL':'NEXT_GAME_SETUP_UNIMPLEMENTED';n.lifecycle=match?'FINAL':'TERMINAL_PENDING';n.result=match?{type:'MATCH_WIN',gameId:q(n).gameId,winnerSeatId:seat}:q(n).gameResult;c(n).bonusDrawRemaining=0;r.events=r.events.filter(e=>e.type!=='BONUS_DRAW_EARNED');r.events[0].payload.nextPhase=n.phase;r.events.push({type:'GAME_WIN',payload:{seatId:seat,gameId:q(n).gameId}});if(match)r.events.push({type:'MATCH_WIN',payload:{seatId:seat,gameId:q(n).gameId}});
 }else cancelIfDue(s,n,'OTHER_FIRST_ACTION_OR_HAND_REMAINS');return r;
}
function drawBeginning(s,a){gate(s,a);if(s.phase!=='TURN_START')fail('BEGINNING_DRAW_UNAVAILABLE');if(q(s).ownTurnsBySeat[a.seatId]===1)fail('FIRST_OWN_TURN_NO_BEGINNING_DRAW');if(!empty(a.payload))fail('EMPTY_PAYLOAD_REQUIRED');if(!s.zones[c(s).deckZoneIdsBySeat[a.seatId]].cardIds.length)fail('BEGINNING_EXHAUSTION_CONTEXT_UNIMPLEMENTED');const r=normal.actions.DRAW_BONUS(asNormal(s,'BONUS_DRAW_CHOICE'),a);c(r.state).pendingDraw.stage='BEGINNING';r.state.rules.normalActionRemaining=1;q(r.state).firstGameplayActionTaken=true;cancelIfDue(s,r.state,'BEGINNING_DRAW');r.events[0].type='BEGINNING_DRAW_VIEWED';return r;}
function skipBeginning(s,a){gate(s,a);if(!empty(a.payload))fail('EMPTY_PAYLOAD_REQUIRED');if(s.phase!=='TURN_START')fail('BEGINNING_DRAW_UNAVAILABLE');const n=structuredClone(s);n.phase='NORMAL_ACTION';return {state:n,events:[{type:'BEGINNING_DRAW_SKIPPED',payload:{seatId:a.seatId,bookkeepingOnly:true}}]};}
function delegated(type){return (s,a)=>{gate(s,a);const beginning=s.phase==='DRAW_PENDING'&&c(s).pendingDraw.stage==='BEGINNING';const r=normal.actions[type](asNormal(s),a),n=r.state;
 if(beginning&&['KEEP_DRAWN','RETURN_DRAWN'].includes(type)){n.phase='NORMAL_ACTION';n.rules.normalActionRemaining=1;r.events[0].type=type==='KEEP_DRAWN'?'BEGINNING_DRAW_KEPT':'BEGINNING_DRAW_RETURNED';}
 if(type==='DRAW_BONUS'){q(n).firstGameplayActionTaken=true;cancelIfDue(s,n,'OTHER_DRAW');}
 if(type==='END_TURN'){cancelIfDue(s,n,'OWN_TURN_ENDED');n.phase='TURN_START';n.rules.normalActionRemaining=1;q(n).ownTurnsBySeat[n.activeSeatId]++;q(n).firstGameplayActionTaken=false;const intent=q(n).intentsBySeat[n.activeSeatId];if(intent?.status==='PENDING'&&q(n).ownTurnsBySeat[n.activeSeatId]>intent.declaredOwnTurn+1)intent.status='CANCELLED';}
 return r;
};}
const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;
const choice=(type,label,payload={})=>({id:JSON.stringify([type,payload]),label,type,payload});
function lists(args){const {state:s,actor}=args;assertCheckState(s);const choices=[],unimplemented=[];if(!audience(args)||actor.seatId!==s.activeSeatId)return {choices,unimplemented};const missing=(type,reason)=>unimplemented.push({...choice(type,reason),reason});
 if(terminal(s)){if(s.phase==='NEXT_GAME_SETUP_UNIMPLEMENTED')missing('START_NEXT_GAME','NEXT_GAME_SETUP_UNIMPLEMENTED');return {choices,unimplemented};}
 if(!q(s).effectResponseClear||q(s).controlledCardIds.length){missing('RESOLVE_CHECK_CONTEXT','CHECK_CONTEXT_UNIMPLEMENTED');return {choices,unimplemented};}
 const normalized={...args,state:asNormal(s)};choices.push(...normal.choicesForState(normalized));unimplemented.push(...normal.unimplementedForState(normalized));
 if(c(s).obligations.length)return {choices,unimplemented};
 if(['NORMAL_ACTION','TURN_START','BONUS_DRAW_CHOICE','END_READY'].includes(s.phase)&&hand(s).cardIds.length===1&&q(s).intentsBySeat[actor.seatId]?.status!=='PENDING')choices.push(choice('DECLARE_CHECK','Declare Check for this exact hand card'));
 if(s.phase==='TURN_START'){
  choices.push(choice('SKIP_BEGINNING','Skip optional beginning draw (bookkeeping only)'));
  if(q(s).ownTurnsBySeat[actor.seatId]===1)return {choices,unimplemented};
  const drawArgs={...args,state:asNormal(s,'BONUS_DRAW_CHOICE')},offered=normal.choicesForState(drawArgs).find(x=>x.type==='DRAW_BONUS');
  if(offered)choices.push(choice('DRAW_BEGINNING','View top card as optional beginning draw'));
  else {const why=normal.unimplementedForState(drawArgs).find(x=>x.type==='DRAW_BONUS')?.reason;missing('DRAW_BEGINNING',why==='EMPTY_POST_ACTION_DRAW_UNIMPLEMENTED'?'BEGINNING_EXHAUSTION_CONTEXT_UNIMPLEMENTED':why??'BEGINNING_DRAW_UNIMPLEMENTED');}
 }
 return {choices,unimplemented};
}
const checkRuleset=Object.freeze({id:CHECK_RULESET_ID,version:CHECK_RULESET_VERSION,
 actions:Object.freeze({DECLARE_CHECK:declare,PLAY_NUMBERED:play,DRAW_BEGINNING:drawBeginning,SKIP_BEGINNING:skipBeginning,...Object.fromEntries(['DRAW_BONUS','DECLINE_BONUS','KEEP_DRAWN','RETURN_DRAWN','END_TURN','PLAY_DRAWN'].map(type=>[type,delegated(type)]))}),
 assertInvariants:assertCheckState,deriveFacts:normal.deriveFacts,choicesForState:args=>lists(args).choices,unimplementedForState:args=>lists(args).unimplemented,
 publicViewForState:args=>{assertCheckState(args.state);const s=args.state,v=normal.publicViewForState({...args,state:asNormal(s)}),x=q(s);return {...v,scope:'PARTIAL_CHECK_NORMAL_WIN',phase:s.phase,pendingDraw:v.pendingDraw?{...v.pendingDraw,stage:c(s).pendingDraw.stage}:null,ownCheck:x.intentsBySeat[args.actor.seatId],declaredChecks:s.seatOrder.map(seatId=>({seatId,status:x.intentsBySeat[seatId]?.status??'NONE'})),gameWinsBySeat:x.gameWinsBySeat,gameLossesBySeat:x.gameLossesBySeat,matchWinnerSeatId:x.matchWinnerSeatId,gameResult:x.gameResult};}
});

return Object.freeze({CHECK_RULESET_ID,CHECK_RULESET_VERSION,assertCheckState,checkRuleset});
})();
function firstHandBonus(s,seat){return s.rules.opening?.firstHandBonusTakenBySeat?.[seat]===true?1:0;}
function assertFirstHandBonusRecord(s){
 const r=s.rules.opening;if(!r||!Object.hasOwn(r,'firstHandBonusTakenBySeat'))return;
 const flags=r.firstHandBonusTakenBySeat;
 if(!flags||typeof flags!=='object'||Array.isArray(flags)||Object.keys(flags).length!==s.seatOrder.length||!s.seatOrder.every(seat=>Object.hasOwn(flags,seat)&&typeof flags[seat]==='boolean'&&(!flags[seat]||r.acceptedBySeat?.[seat]===true)))throw new B0.ProtocolError(B0.ERROR.INVARIANT_FAILED,{name:'EXACT_FIRST_HAND_BONUS_RECORD'});
}
const B7=(()=>{
const {assertBaseInvariants}=B1;
const {ProtocolError,ERROR}=B0;
const {assertFullCoreProfile,publicOpeningCard}=B3;
const OPENING_RULESET_ID='backup-strats-prepared-full-core-opening';
const OPENING_RULESET_VERSION='0.4.0-sourced-partial';
const phases=['ORDER_REVEAL','ORDER_TIE_UNIMPLEMENTED','HAND1_DEAL','HAND1_CHOICE','SETUP_PILES_PENDING'];
const o=s=>s.rules.opening;
const zone=(s,seat,kind)=>s.zones[o(s).zoneIdsBySeat[seat][kind]];
const own=(x,k)=>x!=null&&Object.hasOwn(x,k);
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function fail(reason){throw new ProtocolError(reason.endsWith('_UNIMPLEMENTED')?'IMPLEMENTATION_UNAVAILABLE':ERROR.ACTION_NOT_LEGAL,{reason});}
function assertOpeningState(s){
 assertBaseInvariants(s);inv(s.lifecycle==='GENESIS'&&s.result===null,'OPENING_NOT_ACTIVE_OR_TERMINAL');inv(phases.includes(s.phase),'SUPPORTED_OPENING_PHASE');inv(o(s),'EXPLICIT_OPENING_STATE');assertFullCoreProfile(s);
 const r=o(s);inv(r.zoneIdsBySeat&&r.revealsBySeat&&r.acceptedBySeat&&Array.isArray(r.turnOrder),'EXPLICIT_OPENING_RECORDS');assertFirstHandBonusRecord(s);
 inv(s.zoneOrder.length===8,'OPENING_ZONES_ONLY');const seen=new Set();
 for(const seat of s.seatOrder){
  for(const [name,kind] of [['deck','DECK'],['hand','HAND'],['candidate','CANDIDATE'],['order','ORDER']]){const z=zone(s,seat,name);inv(z&&z.zoneId===r.zoneIdsBySeat[seat][name]&&z.kind===kind&&z.ownerSeatId===seat&&!seen.has(z.zoneId),'DISTINCT_OWNED_OPENING_ZONE');seen.add(z.zoneId);inv(z.cardIds.every(id=>s.cards[id].ownerSeatId===seat),'OPENING_ZONE_OWNERSHIP');}
  inv(own(r.revealsBySeat,seat)&&typeof r.acceptedBySeat[seat]==='boolean','EXPLICIT_PER_SEAT_OPENING');
  const reveal=r.revealsBySeat[seat];if(reveal){inv(Array.isArray(reveal.encounteredCardIds)&&reveal.encounteredCardIds.length>0&&new Set(reveal.encounteredCardIds).size===reveal.encounteredCardIds.length,'EXACT_ENCOUNTER_SEQUENCE');inv(reveal.encounteredCardIds.every(id=>own(s.cards,id)&&s.cards[id].ownerSeatId===seat),'OWNED_ENCOUNTERED_CARDS');inv(reveal.encounteredCardIds.at(-1)===reveal.numberedCardId&&s.cards[reveal.numberedCardId].kind==='NUMBERED','ACTUAL_NUMBERED_ORDER_CARD');inv(reveal.encounteredCardIds.slice(0,-1).every(id=>s.cards[id].kind!=='NUMBERED'),'SKIPPED_NONNUMBERED_ONLY');}
  if(s.phase==='ORDER_REVEAL'){inv(zone(s,seat,'hand').cardIds.length===0&&zone(s,seat,'candidate').cardIds.length===0&&!r.acceptedBySeat[seat],'NO_PREMATURE_HAND');inv(JSON.stringify(zone(s,seat,'order').cardIds)===JSON.stringify(reveal?[reveal.numberedCardId]:[]),'CAPTURED_ORDER_CARD_ZONE');}
  else inv(zone(s,seat,'order').cardIds.length===0,'ORDER_CARDS_RETURNED_ONCE');
  if(r.acceptedBySeat[seat])inv(zone(s,seat,'hand').cardIds.length===5+firstHandBonus(s,seat)&&zone(s,seat,'candidate').cardIds.length===0,'ACCEPTED_EXACT_FIRST_HAND_SIZE');
  else inv(zone(s,seat,'hand').cardIds.length===0,'UNACCEPTED_HAND_EMPTY');
  inv(zone(s,seat,'candidate').cardIds.length===(s.phase==='HAND1_CHOICE'&&s.activeSeatId===seat?5:0),'EXCLUSIVE_CANDIDATE_ONE');
 }
 const captured=s.seatOrder.filter(seat=>r.revealsBySeat[seat]);
 if(s.phase==='ORDER_REVEAL')inv(captured.length<2&&r.turnOrder.length===0&&s.activeSeatId===null,'ROUND_CAPTURE_PHASE');
 else {inv(captured.length===2,'COMPLETED_REVEAL_ROUND');const numbers=s.seatOrder.map(seat=>s.cards[r.revealsBySeat[seat].numberedCardId].number);if(s.phase==='ORDER_TIE_UNIMPLEMENTED')inv(numbers[0]===numbers[1]&&r.turnOrder.length===0&&s.activeSeatId===null,'NO_INVENTED_TIE_WINNER');else {inv(numbers[0]!==numbers[1]&&r.turnOrder[0]===(numbers[0]>numbers[1]?s.seatOrder[0]:s.seatOrder[1]),'HIGHEST_ACTUAL_NUMBER_FIRST');inv(r.turnOrder.length===2&&new Set(r.turnOrder).size===2&&r.turnOrder.every(seat=>s.seatOrder.includes(seat)),'EXPLICIT_RESOLVED_ORDER');if(s.phase==='SETUP_PILES_PENDING')inv(s.activeSeatId===null&&s.seatOrder.every(seat=>r.acceptedBySeat[seat]),'BOTH_ACCEPTED_BEFORE_SETUP');else inv(s.activeSeatId===r.turnOrder.find(seat=>!r.acceptedBySeat[seat]),'HAND_CHOICES_IN_ORDER');}}
}
function gate(s,a){assertOpeningState(s);if(!s.seatOrder.includes(a.seatId))fail('UNKNOWN_SEAT');if(!a.payload||typeof a.payload!=='object'||Array.isArray(a.payload)||Object.keys(a.payload).length)fail('EMPTY_PAYLOAD_REQUIRED');if(s.phase==='ORDER_TIE_UNIMPLEMENTED')fail('ORDER_TIE_UNIMPLEMENTED');if(s.phase==='SETUP_PILES_PENDING')fail('PILE_GENESIS_UNIMPLEMENTED');}
function reindex(s,z){z.cardIds.forEach((id,i)=>{s.cards[id].zoneId=z.zoneId;s.cards[id].orderIndex=i;});}
function move(s,id,from,to){from.cardIds.splice(from.cardIds.indexOf(id),1);to.cardIds.push(id);reindex(s,from);reindex(s,to);}
function reveal(s,a){gate(s,a);if(s.phase!=='ORDER_REVEAL')fail('ORDER_ROUND_UNAVAILABLE');if(o(s).revealsBySeat[a.seatId])fail('ORDER_ALREADY_CAPTURED');const n=structuredClone(s),deck=zone(n,a.seatId,'deck'),encountered=[];let numbered=null;
 for(let count=0;count<43;count++){const id=deck.cardIds[0];encountered.push(id);if(n.cards[id].kind==='NUMBERED'){numbered=id;move(n,id,deck,zone(n,a.seatId,'order'));break;}deck.cardIds.push(deck.cardIds.shift());reindex(n,deck);}
 if(numbered===null)fail('ORDER_RECYCLING_UNIMPLEMENTED');o(n).revealsBySeat[a.seatId]={numberedCardId:numbered,encounteredCardIds:encountered};
 if(n.seatOrder.some(seat=>!o(n).revealsBySeat[seat]))return {state:n,events:[{type:'ORDER_SUBMISSION_CAPTURED',payload:{seatId:a.seatId}}]};
 for(const seat of n.seatOrder)move(n,o(n).revealsBySeat[seat].numberedCardId,zone(n,seat,'order'),zone(n,seat,'deck'));
 const [aSeat,bSeat]=n.seatOrder,an=n.cards[o(n).revealsBySeat[aSeat].numberedCardId].number,bn=n.cards[o(n).revealsBySeat[bSeat].numberedCardId].number;
 if(an===bn){n.phase='ORDER_TIE_UNIMPLEMENTED';n.activeSeatId=null;}else{o(n).turnOrder=an>bn?[aSeat,bSeat]:[bSeat,aSeat];n.activeSeatId=o(n).turnOrder[0];n.phase='HAND1_DEAL';}
 return {state:n,events:[{type:'ORDER_ROUND_REVEALED',payload:{reveals:n.seatOrder.map(seatId=>({seatId,encounteredCardIds:o(n).revealsBySeat[seatId].encounteredCardIds})),turnOrder:o(n).turnOrder,tied:an===bn}}]};
}
function deal(s,a){gate(s,a);if(s.phase!=='HAND1_DEAL')fail('CANDIDATE_DEAL_UNAVAILABLE');if(s.activeSeatId!==a.seatId)fail('NOT_ACTIVE_OPENING_SEAT');const n=structuredClone(s),deck=zone(n,a.seatId,'deck');for(let i=0;i<5;i++)move(n,deck.cardIds[0],deck,zone(n,a.seatId,'candidate'));n.phase='HAND1_CHOICE';return {state:n,events:[{type:'CANDIDATE_ONE_DEALT',payload:{seatId:a.seatId,count:5}}]};}
function acceptWithBonus(s,a){
 gate(s,a);if(s.phase!=='HAND1_CHOICE')fail('CANDIDATE_ACCEPT_UNAVAILABLE');if(s.activeSeatId!==a.seatId)fail('NOT_ACTIVE_OPENING_SEAT');if(zone(s,a.seatId,'deck').cardIds.length===0)fail('FIRST_HAND_BONUS_DECK_EMPTY');
 const result=accept(s,a),n=result.state,deck=zone(n,a.seatId,'deck');move(n,deck.cardIds[0],deck,zone(n,a.seatId,'hand'));
 if(!own(o(n),'firstHandBonusTakenBySeat'))o(n).firstHandBonusTakenBySeat=Object.fromEntries(n.seatOrder.map(seat=>[seat,false]));
 o(n).firstHandBonusTakenBySeat[a.seatId]=true;
 return {state:n,events:[{type:'FIRST_HAND_ACCEPTED',payload:{seatId:a.seatId,bonusTaken:true}}]};
}
function accept(s,a){gate(s,a);if(s.phase!=='HAND1_CHOICE')fail('CANDIDATE_ACCEPT_UNAVAILABLE');if(s.activeSeatId!==a.seatId)fail('NOT_ACTIVE_OPENING_SEAT');const n=structuredClone(s),candidate=zone(n,a.seatId,'candidate');for(const id of [...candidate.cardIds])move(n,id,candidate,zone(n,a.seatId,'hand'));o(n).acceptedBySeat[a.seatId]=true;const next=o(n).turnOrder.find(seat=>!o(n).acceptedBySeat[seat]);n.phase=next?'HAND1_DEAL':'SETUP_PILES_PENDING';n.activeSeatId=next??null;return {state:n,events:[{type:'FIRST_HAND_ACCEPTED',payload:{seatId:a.seatId,bonusTaken:false}}]};}
const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;
const choice=(type,label)=>({id:type,label,type,payload:{}});
function lists(args){const {state:s,actor}=args;assertOpeningState(s);const choices=[],unimplemented=[];if(!audience(args))return {choices,unimplemented};const missing=(type,label,reason)=>unimplemented.push({...choice(type,label),reason});
 if(s.phase==='ORDER_REVEAL'&&!o(s).revealsBySeat[actor.seatId])choices.push(choice('ORDER_REVEAL','Capture next numbered card from my agreed deck top'));
 if(s.phase==='ORDER_TIE_UNIMPLEMENTED')missing('CONTINUE_ORDER_TIE','Continue tied order discovery','ORDER_TIE_UNIMPLEMENTED');
 if(s.activeSeatId===actor.seatId&&s.phase==='HAND1_DEAL')choices.push(choice('DEAL_CANDIDATE_ONE','Deal first five-card candidate from my deck top'));
 if(s.activeSeatId===actor.seatId&&s.phase==='HAND1_CHOICE'){choices.push(choice('ACCEPT_FIRST_NO_BONUS','Accept first candidate without bonus'));choices.push(choice('ACCEPT_FIRST_WITH_BONUS','Accept first candidate with one blind deck-top bonus'));missing('SAVE_FIRST_CONTINUE','Save first hand and continue candidate sequence','LATER_CANDIDATES_UNIMPLEMENTED');}
 if(s.phase==='SETUP_PILES_PENDING')missing('SETUP_PILES','Resolve sourced pile setup','PILE_GENESIS_UNIMPLEMENTED');return {choices,unimplemented};
}
const openingRuleset=Object.freeze({id:OPENING_RULESET_ID,version:OPENING_RULESET_VERSION,actions:Object.freeze({ORDER_REVEAL:reveal,DEAL_CANDIDATE_ONE:deal,ACCEPT_FIRST_NO_BONUS:accept,ACCEPT_FIRST_WITH_BONUS:acceptWithBonus}),assertInvariants:assertOpeningState,deriveFacts:({events})=>events.map(e=>({type:e.type,...e.payload})),choicesForState:args=>lists(args).choices,unimplementedForState:args=>lists(args).unimplemented,
 publicViewForState:args=>{const {state:s,actor}=args;assertOpeningState(s);if(!audience(args))throw Error('Actor audience required');const countsBySeat=Object.fromEntries(s.seatOrder.map(seat=>[seat,Object.fromEntries(['deck','hand','candidate','order'].map(k=>[k,zone(s,seat,k).cardIds.length]))]));return {phase:s.phase,revision:s.revision,activeSeatId:s.activeSeatId,turnOrder:o(s).turnOrder,countsBySeat,deckCountsBySeat:Object.fromEntries(s.seatOrder.map(seat=>[seat,countsBySeat[seat].deck])),handCountsBySeat:Object.fromEntries(s.seatOrder.map(seat=>[seat,countsBySeat[seat].hand])),acceptedBySeat:o(s).acceptedBySeat,submittedBySeat:Object.fromEntries(s.seatOrder.map(seat=>[seat,!!o(s).revealsBySeat[seat]])),publicOrderReveals:s.phase==='ORDER_REVEAL'?[]:s.seatOrder.map(seatId=>({seatId,encountered:o(s).revealsBySeat[seatId].encounteredCardIds.map(id=>publicOpeningCard(s.cards[id]))})),ownCandidate:zone(s,actor.seatId,'candidate').cardIds.map(id=>publicOpeningCard(s.cards[id])),ownHand:zone(s,actor.seatId,'hand').cardIds.map(id=>publicOpeningCard(s.cards[id])),implementationScope:'PARTIAL_FULL_CORE_OPENING',pilesInitialized:false};}
});

return Object.freeze({OPENING_RULESET_ID,OPENING_RULESET_VERSION,assertOpeningState,openingRuleset});
})();
const B8=(()=>{
const {openingRuleset:opening,assertOpeningState}=B7;
const {checkRuleset:check,assertCheckState}=B6;
const {assertFullCoreProfile,publicOpeningCard}=B3;
const {numberedDefinition}=B2;
const {assertBaseInvariants}=B1;
const {ProtocolError,ERROR}=B0;

const SETUP_BRIDGE_RULESET_ID='backup-strats-prepared-setup-bridge';
const SETUP_BRIDGE_RULESET_VERSION="0.21.0-seer-decline-order-local";
const INTERPRETATION='PREPARED_TOP_ORDINARY_SEEDS_EXACT_CENTRAL_INTERSECTION';
const OPENING_PHASES=new Set(['ORDER_REVEAL','ORDER_TIE_UNIMPLEMENTED','HAND1_DEAL','HAND1_CHOICE','SETUP_PILES_PENDING']);
const FIRST_CENTRAL='FIRST_CENTRAL';
const q=s=>s.rules.setupBridge;
const o=s=>s.rules.opening;
const openingZone=(s,seat,kind)=>s.zones[o(s).zoneIdsBySeat[seat][kind]];
const own=(value,key)=>value!=null&&Object.hasOwn(value,key);
const ordinary=card=>{const definition=numberedDefinition(card);return !!definition&&!definition.effect;};
const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;
const exact=(value,keys=[])=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>own(value,key));
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function fail(reason){throw new ProtocolError(ERROR.ACTION_NOT_LEGAL,{reason});}
function unavailable(reason){throw new ProtocolError('IMPLEMENTATION_UNAVAILABLE',{reason});}
function profile(s){
 inv(s.ruleset.id===SETUP_BRIDGE_RULESET_ID&&s.ruleset.version===SETUP_BRIDGE_RULESET_VERSION,'SAME_SETUP_BRIDGE_RULESET');
 const x=q(s);inv(x&&typeof x.gameId==='string'&&x.gameId.length>0,'EXPLICIT_SETUP_GAME_ID');
 inv(x.gameWinTarget===1,'EXPLICIT_INITIAL_TARGET_ONE_PROFILE');
 inv(x.interpretation===INTERPRETATION,'EXPLICIT_BOUNDED_SETUP_INTERPRETATION');assertFirstHandBonusRecord(s);assertFirstCentralPassRecord(s);
}
function setupRecords(s){
 const x=q(s),r=s.rules,seen=new Set();
 inv(x.seedCardIdsBySeat&&x.personalPileIdsBySeat&&x.centralPileId==='central','EXPLICIT_ACTUAL_SETUP_RECORDS');
 inv(o(s).turnOrder.length===2&&new Set(o(s).turnOrder).size===2&&o(s).turnOrder.every(seat=>s.seatOrder.includes(seat)),'RESOLVED_SETUP_ORDER');
 for(const seat of s.seatOrder){
  inv(o(s).acceptedBySeat[seat]===true,'BOTH_HANDS_ACCEPTED_BEFORE_SETUP');
  const reveal=o(s).revealsBySeat[seat],card=s.cards[reveal?.numberedCardId];
  inv(reveal&&card?.ownerSeatId===seat&&!!numberedDefinition(card),'ACTUAL_ORDER_CARD_RETAINED');
  for(const [kind,tag] of [['deck','DECK'],['hand','HAND'],['candidate','CANDIDATE'],['order','ORDER']]){
   const z=openingZone(s,seat,kind);
   inv(z&&z.zoneId===o(s).zoneIdsBySeat[seat][kind]&&z.kind===tag&&z.ownerSeatId===seat&&!seen.has(z.zoneId),'DISTINCT_RETAINED_OPENING_ZONES');seen.add(z.zoneId);
   inv(z.cardIds.every(id=>s.cards[id].ownerSeatId===seat),'RETAINED_OPENING_ZONE_OWNERSHIP');
   if(kind==='candidate'||kind==='order')inv(z.cardIds.length===0,'COMPLETED_OPENING_TEMPORARY_ZONES_EMPTY');
  }
  const pileId=x.personalPileIdsBySeat[seat],pile=r.piles?.[pileId],z=s.zones[pile?.zoneId],seed=s.cards[x.seedCardIdsBySeat[seat]];
  inv(pileId===`${seat}-pile`&&pile?.kind==='PERSONAL'&&pile.ownerSeatId===seat,'OWN_PERSONAL_SETUP_PILE');
  inv(z&&z.zoneId===`${seat}-pile-zone`&&z.kind==='PILE'&&z.ownerSeatId===seat&&!seen.has(z.zoneId),'DISTINCT_PERSONAL_SETUP_ZONE');seen.add(z.zoneId);
  inv(seed?.ownerSeatId===seat&&ordinary(seed)&&z.cardIds[0]===seed.matchCardId,'RETAINED_ACTUAL_ORDINARY_SEED');
  inv(r.handZoneIdsBySeat?.[seat]===openingZone(s,seat,'hand').zoneId,'ACTUAL_OPENING_HAND_CONTINUES');
  const eligible=r.eligiblePileIdsBySeat?.[seat];
  inv(Array.isArray(eligible)&&JSON.stringify(eligible)===JSON.stringify(['central',...s.seatOrder.map(owner=>`${owner}-pile`)]),'EXPLICIT_TWO_PLAYER_ELIGIBLE_PILES');
 }
 const [a,b]=s.seatOrder,an=s.cards[o(s).revealsBySeat[a].numberedCardId].number,bn=s.cards[o(s).revealsBySeat[b].numberedCardId].number;
 inv(an!==bn&&o(s).turnOrder[0]===(an>bn?a:b),'ACTUAL_ORDER_WINNER_RETAINED');
 const central=r.piles?.central,z=s.zones[central?.zoneId];
 inv(Object.keys(r.piles).length===3&&central?.kind==='CENTRAL'&&central.ownerSeatId===null,'EXACT_THREE_SETUP_PILES');
 inv(z&&z.zoneId==='central-zone'&&z.kind==='PILE'&&z.ownerSeatId===null&&!seen.has(z.zoneId),'DISTINCT_CENTRAL_SETUP_ZONE');seen.add(z.zoneId);
 const pending=s.zones['pending-draw'];inv(pending&&pending.zoneId==='pending-draw'&&pending.kind==='PENDING_DRAW'&&pending.ownerSeatId===null&&!seen.has(pending.zoneId),'DISTINCT_SETUP_PENDING_ZONE');seen.add(pending.zoneId);
 inv(s.zoneOrder.length===12&&seen.size===12&&s.zoneOrder.every(id=>seen.has(id)),'EXACT_RETAINED_AND_SETUP_ZONES');
}
const emptyCentral=s=>q(s).emptyCentral;
const lockedHandGrowth=s=>emptyCentral(s)?.lockedHandGrowth;
const lockedHandOwnTurns=s=>s.phase===FIRST_CENTRAL?firstCentralTurn(s).ownTurnsBySeat:s.rules.check.ownTurnsBySeat;
const lockedHandBaseCap=(s,seat)=>o(s).profile.seats[seat].normalHandLimit;
function lockedHandDerived(s){
 const g=lockedHandGrowth(s),turns=lockedHandOwnTurns(s),effective={},increments={},pending={};
 for(const seat of s.seatOrder){
  const burns=g.burns.filter(b=>b.seatId===seat),active=burns.filter(b=>b.dueOwnTurn<=turns[seat]),waiting=burns.filter(b=>b.dueOwnTurn>turns[seat]);
  inv(waiting.length<=1,'ONE_PENDING_LOCKED_HAND_INCREASE_PER_SEAT');
  effective[seat]=lockedHandBaseCap(s,seat)+active.reduce((n,b)=>n+b.originalIncrement,0);
  increments[seat]=burns.length?burns[0].originalIncrement:null;
  pending[seat]=waiting.length?{dueOwnTurn:waiting[0].dueOwnTurn,increment:waiting[0].originalIncrement}:null;
  inv(Number.isSafeInteger(effective[seat])&&effective[seat]>0,'SAFE_LOCKED_HAND_CAP');
 }
 return {effectiveHandLimitsBySeat:effective,originalIncrementsBySeat:increments,pendingBySeat:pending};
}
function assertLockedHandGrowth(s){
 if(s.rules.establishedLocked&&s.rules.continuation){const n=structuredClone(s);n.rules.continuation.effectiveHandLimitsBySeat=Object.fromEntries(n.seatOrder.map(seat=>[seat,lockedHandGrowth(n)?lockedHandDerived(n).effectiveHandLimitsBySeat[seat]:lockedHandBaseCap(n,seat)]));return assertLegacyLockedHandGrowth(n);}
 return assertLegacyLockedHandGrowth(s);
}
function assertLegacyLockedHandGrowth(s){
 const x=emptyCentral(s),g=lockedHandGrowth(s);if(g===undefined){
  if(s.phase!==FIRST_CENTRAL&&s.rules.continuation)inv(exact(s.rules.continuation.effectiveHandLimitsBySeat,s.seatOrder)&&s.seatOrder.every(seat=>s.rules.continuation.effectiveHandLimitsBySeat[seat]===lockedHandBaseCap(s,seat)),'NO_UNRECORDED_LOCKED_HAND_CAP');
  return;
 }
 inv(exact(g,['burns','historyStartPassIndex','priorDrawCountsBySeat','keptDrawsBySeat','initialHandCardIdsBySeat','effectiveHandLimitsBySeat','originalIncrementsBySeat','pendingBySeat'])&&Array.isArray(g.burns)&&g.burns.length>0,'EXACT_LOCKED_HAND_GROWTH_RECORD');
 inv(Number.isSafeInteger(g.historyStartPassIndex)&&g.historyStartPassIndex>=0&&g.historyStartPassIndex===g.burns[0]?.passIndex,'LOCKED_HAND_FIRST_ACCEPTED_BURN_ANCHOR');
 for(const key of ['initialHandCardIdsBySeat','priorDrawCountsBySeat','keptDrawsBySeat','effectiveHandLimitsBySeat','originalIncrementsBySeat','pendingBySeat'])inv(exact(g[key],s.seatOrder),'EXACT_LOCKED_HAND_SEAT_INVENTORY');
 for(const seat of s.seatOrder){
  const ids=g.initialHandCardIdsBySeat[seat],drawn=x.resolvedDrawIdsBySeat[seat];
  inv(Array.isArray(ids)&&ids.length===5+firstHandBonus(s,seat)&&new Set(ids).size===ids.length&&ids.every(id=>s.cards[id]?.ownerSeatId===seat&&!drawn.includes(id)),'LOCKED_HAND_RETAINED_INITIAL_HAND');
  const priorCount=g.priorDrawCountsBySeat[seat],kept=g.keptDrawsBySeat[seat];
  inv(Number.isSafeInteger(priorCount)&&priorCount>=0&&priorCount<=drawn.length&&Array.isArray(kept)&&kept.length===drawn.length-priorCount,'LOCKED_HAND_EXACT_KEPT_HISTORY');
  let last=g.historyStartPassIndex-1;
  for(const [index,d]of kept.entries()){
   inv(exact(d,['cardId','passIndex','ownTurn'])&&d.cardId===drawn[priorCount+index]&&Number.isSafeInteger(d.passIndex)&&d.passIndex>last&&d.passIndex<=x.passes.length&&o(s).turnOrder[d.passIndex%2]===seat&&d.ownTurn===2+Math.floor(d.passIndex/2),'LOCKED_HAND_EXACT_KEEP_TURN');last=d.passIndex;
  }
  if(s.phase===FIRST_CENTRAL)inv(JSON.stringify(openingZone(s,seat,'hand').cardIds)===JSON.stringify([...ids,...drawn]),'LOCKED_HAND_INITIAL_AND_DRAWN_HAND_SEQUENCE');
 }
 const previous={},turns=lockedHandOwnTurns(s);let last=-1;
 for(const b of g.burns){
  inv(exact(b,['seatId','passIndex','ownTurn','capBefore','originalIncrement','dueOwnTurn','handCardIds','resolvedDrawCount']),'EXACT_LOCKED_HAND_BURN');
  inv(s.seatOrder.includes(b.seatId)&&Number.isSafeInteger(b.passIndex)&&b.passIndex>last&&b.passIndex<x.passes.length&&x.passes[b.passIndex]===b.seatId,'LOCKED_HAND_BURN_IS_COMPLETED_OWN_PASS');last=b.passIndex;
  const prior=previous[b.seatId],base=lockedHandBaseCap(s,b.seatId),initialHand=5+firstHandBonus(s,b.seatId);
  inv(b.ownTurn===2+Math.floor(b.passIndex/2)&&Number.isSafeInteger(b.ownTurn)&&b.dueOwnTurn===b.ownTurn+1&&b.ownTurn<=turns[b.seatId],'LOCKED_HAND_EXACT_NEXT_OWN_TURN');
  inv(b.capBefore===(prior?prior.capBefore+prior.originalIncrement:base)&&b.originalIncrement===(prior?prior.originalIncrement:base)&&Number.isSafeInteger(b.capBefore)&&Number.isSafeInteger(b.originalIncrement),'LOCKED_HAND_RETAINED_ORIGINAL_INCREMENT');
  inv(b.resolvedDrawCount===b.capBefore-initialHand&&b.resolvedDrawCount>=0&&b.resolvedDrawCount<=b.ownTurn-2&&b.resolvedDrawCount<=x.resolvedDrawIdsBySeat[b.seatId].length,'LOCKED_HAND_CAPPED_BEFORE_BURN_TURN');
  inv(b.passIndex>=g.historyStartPassIndex&&b.resolvedDrawCount===g.priorDrawCountsBySeat[b.seatId]+g.keptDrawsBySeat[b.seatId].filter(d=>d.passIndex<b.passIndex).length&&!g.keptDrawsBySeat[b.seatId].some(d=>d.passIndex===b.passIndex),'LOCKED_HAND_KEEPS_PRECEDE_BURN_TURN');
  inv(!prior||b.ownTurn-prior.ownTurn>=prior.originalIncrement+1,'LOCKED_HAND_REFILL_PRECEDES_LATER_BURN');
  inv(Array.isArray(b.handCardIds)&&b.handCardIds.length===b.capBefore&&new Set(b.handCardIds).size===b.capBefore,'LOCKED_HAND_EXACT_CAPPED_HAND');
  inv(b.handCardIds.every(id=>s.cards[id]?.ownerSeatId===b.seatId&&ordinary(s.cards[id])&&!s.seatOrder.some(seat=>{const lead=s.cards[q(s).seedCardIdsBySeat[seat]],card=s.cards[id];return ordinary(lead)&&(Math.abs(lead.number-card.number)<=1||lead.rank===card.rank);})), 'LOCKED_HAND_ORDINARY_NO_PLAY_PROOF');
  const drawn=x.resolvedDrawIdsBySeat[b.seatId];inv(JSON.stringify(b.handCardIds)===JSON.stringify([...g.initialHandCardIdsBySeat[b.seatId],...drawn.slice(0,b.resolvedDrawCount)]),'LOCKED_HAND_EXACT_RETAINED_DRAW_PREFIX');
  inv(!prior||prior.handCardIds.every(id=>b.handCardIds.includes(id)),'LOCKED_HAND_RETAINED_PRIOR_HAND');
  const retained=[...openingZone(s,b.seatId,'hand').cardIds,...(s.phase===FIRST_CENTRAL?[]:Object.values(s.rules.piles).flatMap(p=>s.zones[p.zoneId].cardIds))];
  inv(b.handCardIds.every(id=>retained.includes(id)),'LOCKED_HAND_RETAINED_ORDINARY_HAND_OR_PLAYED_CARD');
  previous[b.seatId]=b;
 }
 for(const seat of s.seatOrder)for(const [index,d]of g.keptDrawsBySeat[seat].entries()){
  const cap=lockedHandBaseCap(s,seat)+g.burns.filter(b=>b.seatId===seat&&b.dueOwnTurn<=d.ownTurn).reduce((n,b)=>n+b.originalIncrement,0);
  inv(5+firstHandBonus(s,seat)+g.priorDrawCountsBySeat[seat]+index<cap,'LOCKED_HAND_KEEP_BEGAN_BELOW_EFFECTIVE_CAP');
 }
 const derived=lockedHandDerived(s);
 for(const seat of s.seatOrder){
  inv(g.effectiveHandLimitsBySeat[seat]===derived.effectiveHandLimitsBySeat[seat]&&g.originalIncrementsBySeat[seat]===derived.originalIncrementsBySeat[seat],'LOCKED_HAND_CAP_DERIVED_FROM_BURNS');
  const pending=g.pendingBySeat[seat],want=derived.pendingBySeat[seat];inv(want===null?pending===null:exact(pending,['dueOwnTurn','increment'])&&pending.dueOwnTurn===want.dueOwnTurn&&pending.increment===want.increment,'LOCKED_HAND_EXACT_PENDING_INCREASE');
 }
 if(s.phase!==FIRST_CENTRAL)inv(exact(s.rules.continuation.effectiveHandLimitsBySeat,s.seatOrder)&&s.seatOrder.every(seat=>s.rules.continuation.effectiveHandLimitsBySeat[seat]===derived.effectiveHandLimitsBySeat[seat]),'LOCKED_HAND_ESTABLISHED_CAP_JOIN');
}
function refreshLockedHandGrowth(s){
 const g=lockedHandGrowth(s);if(!g)return [];
 const before=g.effectiveHandLimitsBySeat,derived=lockedHandDerived(s),events=[];
 for(const seat of s.seatOrder)if(before[seat]!==derived.effectiveHandLimitsBySeat[seat])events.push({type:'LOCKED_HAND_CAP_INCREASED',payload:{seatId:seat,previousCap:before[seat],effectiveCap:derived.effectiveHandLimitsBySeat[seat],ownTurn:lockedHandOwnTurns(s)[seat]}});
 Object.assign(g,derived);if(s.phase!==FIRST_CENTRAL)s.rules.continuation.effectiveHandLimitsBySeat={...g.effectiveHandLimitsBySeat};return events;
}
function recordLockedHandBurn(s){
 const x=emptyCentral(s),seat=s.activeSeatId,cap=emptyCentralCap(s,seat);
 inv(x.stage==='SKIPPED'&&x.startingHandCount===cap&&openingZone(s,seat,'hand').cardIds.length===cap,'LOCKED_HAND_BURN_REQUIRES_CAPPED_START_AND_RESOLVED_SKIP');
 if(!lockedHandGrowth(s))x.lockedHandGrowth={burns:[],historyStartPassIndex:x.passes.length,priorDrawCountsBySeat:Object.fromEntries(s.seatOrder.map(id=>[id,x.resolvedDrawIdsBySeat[id].length])),keptDrawsBySeat:Object.fromEntries(s.seatOrder.map(id=>[id,[]])),initialHandCardIdsBySeat:Object.fromEntries(s.seatOrder.map(id=>[id,openingZone(s,id,'hand').cardIds.filter(cardId=>!x.resolvedDrawIdsBySeat[id].includes(cardId))])),effectiveHandLimitsBySeat:Object.fromEntries(s.seatOrder.map(id=>[id,lockedHandBaseCap(s,id)])),originalIncrementsBySeat:Object.fromEntries(s.seatOrder.map(id=>[id,null])),pendingBySeat:Object.fromEntries(s.seatOrder.map(id=>[id,null]))};
 const g=lockedHandGrowth(s),ownTurn=firstCentralTurn(s).ownTurnsBySeat[seat],increment=g.originalIncrementsBySeat[seat]??cap;
 g.burns.push({seatId:seat,passIndex:x.passes.length,ownTurn,capBefore:cap,originalIncrement:increment,dueOwnTurn:ownTurn+1,handCardIds:[...openingZone(s,seat,'hand').cardIds],resolvedDrawCount:x.resolvedDrawIdsBySeat[seat].length});
 return {type:'LOCKED_HAND_BURNED',payload:{seatId:seat,effectiveCap:cap,increment,dueOwnTurn:ownTurn+1,bonusDrawEarned:false}};
}
function recordLockedHandKeep(s,seat,cardId){
 const g=lockedHandGrowth(s);if(g)g.keptDrawsBySeat[seat].push({cardId,passIndex:emptyCentral(s).passes.length,ownTurn:firstCentralTurn(s).ownTurnsBySeat[seat]});
}
function lockedHandPublicFields(s){
 const g=lockedHandGrowth(s);if(!g)return {};
 return {effectiveHandLimitsBySeat:{...g.effectiveHandLimitsBySeat},originalHandLimitIncrementsBySeat:{...g.originalIncrementsBySeat},pendingHandLimitGrowthBySeat:structuredClone(g.pendingBySeat)};
}

const emptyCentralCap=(s,seat)=>lockedHandGrowth(s)?.effectiveHandLimitsBySeat[seat]??lockedHandBaseCap(s,seat);
const emptyCentralResolved=x=>['SKIPPED','KEPT','RETURNED'].includes(x?.stage);
function assertEmptyCentralRecord(s){
 const x=emptyCentral(s);if(x===undefined)return;
 inv(firstCentralPasses(s).length===2&&exact(x,['passes','stage','pendingDraw','startingHandCount','resolvedDrawIdsBySeat',...(own(x,'lockedHandGrowth')?['lockedHandGrowth']:[])]),'EXACT_EMPTY_CENTRAL_RECORD');
 inv(Array.isArray(x.passes)&&x.passes.every((seat,index)=>seat===o(s).turnOrder[index%2]),'EXACT_LATER_EMPTY_CENTRAL_PASS_HISTORY');
 inv(['CHOICE','PENDING','SKIPPED','KEPT','RETURNED','PLACED'].includes(x.stage),'EXPLICIT_EMPTY_CENTRAL_STAGE');
 inv(Number.isSafeInteger(x.startingHandCount)&&x.startingHandCount>=0,'EXACT_EMPTY_CENTRAL_STARTING_HAND');
 inv(exact(x.resolvedDrawIdsBySeat,s.seatOrder),'EXACT_EMPTY_CENTRAL_DRAW_INVENTORY');
 const ids=[];for(const seat of s.seatOrder){const drawn=x.resolvedDrawIdsBySeat[seat];inv(Array.isArray(drawn)&&drawn.every(id=>s.cards[id]?.ownerSeatId===seat),'OWN_RESOLVED_BEGINNING_CARDS');ids.push(...drawn);}
 inv(new Set(ids).size===ids.length,'DISTINCT_RESOLVED_BEGINNING_CARDS');assertLockedHandGrowth(s);
 if(s.phase!==FIRST_CENTRAL){inv(x.stage==='PLACED'&&x.pendingDraw===null,'CENTRAL_PLACEMENT_RESOLVED_BEGINNING');return;}
 inv(x.stage!=='PLACED'&&s.activeSeatId===firstCentralTurn(s).seatId,'EMPTY_CENTRAL_TURN_SEQUENCE');
 for(const seat of s.seatOrder){
  const hand=openingZone(s,seat,'hand'),deck=openingZone(s,seat,'deck'),drawn=x.resolvedDrawIdsBySeat[seat],pending=x.stage==='PENDING'&&seat===s.activeSeatId?1:0;
  inv(drawn.every(id=>hand.cardIds.includes(id))&&hand.cardIds.length===5+firstHandBonus(s,seat)+drawn.length&&deck.cardIds.length===37-firstHandBonus(s,seat)-drawn.length-pending,'EXACT_EMPTY_CENTRAL_HAND_DECK_COUNTS');
 }
 inv(x.startingHandCount===openingZone(s,s.activeSeatId,'hand').cardIds.length-(x.stage==='KEPT'?1:0),'RETAINED_TURN_START_HAND_SIZE');
 const pending=s.zones['pending-draw'];
 if(x.stage==='PENDING'){
  const d=x.pendingDraw;inv(exact(d,['cardId','seatId','deckZoneId','stage'])&&d.stage==='BEGINNING'&&d.seatId===s.activeSeatId&&d.deckZoneId===openingZone(s,s.activeSeatId,'deck').zoneId,'EXACT_EMPTY_CENTRAL_PENDING_CONTEXT');
  inv(pending.cardIds.length===1&&pending.cardIds[0]===d.cardId&&s.cards[d.cardId]?.ownerSeatId===s.activeSeatId,'EXACT_EMPTY_CENTRAL_PENDING_CARD');
  inv(x.startingHandCount<emptyCentralCap(s,s.activeSeatId),'PENDING_DRAW_BEGAN_BELOW_CAP');
 }else inv(x.pendingDraw===null&&pending.cardIds.length===0,'NO_ORPHAN_EMPTY_CENTRAL_DRAW');
}
function assertEmptyCentralState(s){
 assertBaseInvariants(s);assertFullCoreProfile(s);setupRecords(s);assertEmptyCentralRecord(s);
 inv(s.lifecycle==='GENESIS'&&s.result===null,'EMPTY_CENTRAL_STILL_UNESTABLISHED');
 inv(s.rules.normalActionRemaining===1&&s.rules.scope===undefined&&s.rules.check===undefined&&s.rules.continuation===undefined,'NO_PREMATURE_ESTABLISHED_ACTION_STATE');
 inv(q(s).firstCentralCardId===undefined&&q(s).firstCentralSeatId===undefined,'NO_SYNTHETIC_CENTRAL_OPENING');
 for(const seat of s.seatOrder){const pile=s.rules.piles[q(s).personalPileIdsBySeat[seat]];inv(s.zones[pile.zoneId].cardIds.length===1&&pile.leadCardId===q(s).seedCardIdsBySeat[seat]&&pile.leadSeatId===seat&&pile.access==='OPEN','RETAINED_EMPTY_CENTRAL_PERSONAL_SEEDS');}
 const central=s.rules.piles.central;inv(s.zones[central.zoneId].cardIds.length===0&&central.leadCardId===null&&central.leadSeatId===null&&central.access==='OPEN','EMPTY_CENTRAL_HAS_NO_PRETEND_LEAD');
}
function emptyCentralContextReason(s){
 const known=['opening','setupBridge','normalActionRemaining','handZoneIdsBySeat','eligiblePileIdsBySeat','piles'];
 if(Object.keys(s.rules).some(key=>!known.includes(key))||!exact(q(s),['gameId','gameWinTarget','interpretation','seedCardIdsBySeat','personalPileIdsBySeat','centralPileId','firstCentralPasses',...(own(q(s),'emptyCentral')?['emptyCentral']:[])])||Object.values(s.rules.piles).some(p=>!exact(p,['zoneId','kind','ownerSeatId','leadCardId','leadSeatId','access'])))return 'EMPTY_CENTRAL_CONTEXT_UNIMPLEMENTED';
 return null;
}
function emptyCentralRequire(reason){if(reason){if(reason.endsWith('_UNIMPLEMENTED'))unavailable(reason);fail(reason);}}
function emptyCentralGate(s,a,keys=[]){
 assertSetupBridgeState(s);if(s.phase!==FIRST_CENTRAL||firstCentralPasses(s).length!==2)fail('LATER_EMPTY_CENTRAL_UNAVAILABLE');
 if(a.seatId!==s.activeSeatId)fail('NOT_ACTIVE_PLAYER');if(!exact(a.payload,keys))fail(keys.length?'EXACT_PENDING_CARD_AND_TARGET_REQUIRED':'EMPTY_PAYLOAD_REQUIRED');emptyCentralRequire(emptyCentralContextReason(s));
}
function beginEmptyCentral(s,a){
 emptyCentralGate(s,a);if(emptyCentral(s))fail('EMPTY_CENTRAL_ALREADY_BEGUN');
 const n=structuredClone(s);q(n).emptyCentral={passes:[],stage:'CHOICE',pendingDraw:null,startingHandCount:openingZone(n,n.activeSeatId,'hand').cardIds.length,resolvedDrawIdsBySeat:Object.fromEntries(n.seatOrder.map(seat=>[seat,[]]))};
 return {state:n,events:[{type:'EMPTY_CENTRAL_TURN_BEGUN',payload:{seatId:a.seatId,turnNumber:firstCentralTurn(n).turnNumber}}]};
}
function emptyCentralDrawReason(s){
 if(openingZone(s,s.activeSeatId,'deck').cardIds.length===0)return 'BEGINNING_EXHAUSTION_CONTEXT_UNIMPLEMENTED';
 if(openingZone(s,s.activeSeatId,'hand').cardIds.length>=emptyCentralCap(s,s.activeSeatId))return 'CAPPED_EMPTY_CENTRAL_DRAW_UNIMPLEMENTED';return null;
}
function emptyCentralChoice(s,a,draw){
 emptyCentralGate(s,a);if(emptyCentral(s)?.stage!=='CHOICE')fail('BEGINNING_DRAW_UNAVAILABLE');
 if(draw)emptyCentralRequire(emptyCentralDrawReason(s));
 const n=structuredClone(s),x=emptyCentral(n);
 if(draw){const deck=openingZone(n,a.seatId,'deck'),id=deck.cardIds[0];move(n,id,deck,n.zones['pending-draw']);x.stage='PENDING';x.pendingDraw={cardId:id,seatId:a.seatId,deckZoneId:deck.zoneId,stage:'BEGINNING'};}
 else x.stage='SKIPPED';
 return {state:n,events:[{type:draw?'EMPTY_CENTRAL_BEGINNING_VIEWED':'EMPTY_CENTRAL_BEGINNING_SKIPPED',payload:{seatId:a.seatId}}]};
}
function emptyCentralResolve(s,a,keep){
 emptyCentralGate(s,a,['cardId']);const x=emptyCentral(s);if(x?.stage!=='PENDING')fail('NO_PENDING_DRAW');if(a.payload.cardId!==x.pendingDraw.cardId)fail('PENDING_CARD_ID_MISMATCH');
 if(keep&&openingZone(s,a.seatId,'hand').cardIds.length>=emptyCentralCap(s,a.seatId))unavailable('CAPPED_EMPTY_CENTRAL_DRAW_UNIMPLEMENTED');
 const n=structuredClone(s),next=emptyCentral(n),id=a.payload.cardId,pending=n.zones['pending-draw'];
 if(keep){move(n,id,pending,openingZone(n,a.seatId,'hand'));next.resolvedDrawIdsBySeat[a.seatId].push(id);recordLockedHandKeep(n,a.seatId,id);}
 else {const deck=openingZone(n,a.seatId,'deck');pending.cardIds.shift();deck.cardIds.unshift(id);reindex(n,pending);reindex(n,deck);}
 next.pendingDraw=null;next.stage=keep?'KEPT':'RETURNED';
 return {state:n,events:[{type:keep?'EMPTY_CENTRAL_BEGINNING_KEPT':'EMPTY_CENTRAL_BEGINNING_RETURNED',payload:{seatId:a.seatId}}]};
}
function emptyCentralPlayReason(s){
 const reason=emptyCentralContextReason(s);if(reason)return reason;
 if(!emptyCentral(s))return 'EMPTY_CENTRAL_BEGIN_REQUIRED';
 if(emptyCentral(s).stage==='PENDING')return 'DRAW_RESOLUTION_REQUIRED';
 if(!emptyCentralResolved(emptyCentral(s)))return 'BEGINNING_CHOICE_UNRESOLVED';return null;
}
function emptyCentralEndReason(s){
 const reason=emptyCentralPlayReason(s);if(reason)return reason;
 const hand=openingZone(s,s.activeSeatId,'hand').cardIds;
 if(!hand.every(id=>ordinary(s.cards[id])))return 'EMPTY_CENTRAL_ACTION_COVERAGE_UNIMPLEMENTED';
 if(hand.some(cardId=>centralReason(s,s.activeSeatId,{cardId})===null))return 'FIRST_CENTRAL_PLAY_AVAILABLE';
 if(emptyCentral(s).startingHandCount>emptyCentralCap(s,s.activeSeatId))return 'ELEVATED_OPENING_LOCKED_HAND_UNIMPLEMENTED';
 return null;
}
function endEmptyCentral(s,a){
 emptyCentralGate(s,a);emptyCentralRequire(emptyCentralEndReason(s));const n=structuredClone(s),x=emptyCentral(n),burn=x.startingHandCount===emptyCentralCap(n,a.seatId),events=burn?[recordLockedHandBurn(n)]:[];x.passes.push(a.seatId);n.activeSeatId=firstCentralTurn(n).seatId;x.stage='CHOICE';x.startingHandCount=openingZone(n,n.activeSeatId,'hand').cardIds.length;events.push({type:'EMPTY_CENTRAL_TURN_ENDED',payload:{seatId:a.seatId,nextSeatId:n.activeSeatId,turnNumber:firstCentralTurn(n).turnNumber,bonusDrawEarned:false}},...refreshLockedHandGrowth(n));
 return {state:n,events};
}
function playEmptyCentralDrawn(s,a){
 emptyCentralGate(s,a,['cardId','pileId']);const x=emptyCentral(s);if(x?.stage!=='PENDING')fail('NO_PENDING_DRAW');if(a.payload.cardId!==x.pendingDraw.cardId)fail('PENDING_CARD_ID_MISMATCH');if(a.payload.pileId!=='central')fail('FIRST_CENTRAL_TARGET_REQUIRED');if(!ordinary(s.cards[a.payload.cardId]))unavailable('EMPTY_CENTRAL_DRAWN_EFFECT_UNIMPLEMENTED');
 const prepared=emptyCentralResolve(s,{...a,payload:{cardId:a.payload.cardId}},true).state;
 return firstCentral(prepared,{...a,payload:{cardId:a.payload.cardId}});
}
function emptyCentralAction(s,a,type){
 if(type==='DRAW_BEGINNING')return emptyCentralChoice(s,a,true);
 if(type==='SKIP_BEGINNING')return emptyCentralChoice(s,a,false);
 if(type==='KEEP_DRAWN')return emptyCentralResolve(s,a,true);
 if(type==='RETURN_DRAWN')return emptyCentralResolve(s,a,false);
 if(type==='PLAY_DRAWN')return playEmptyCentralDrawn(s,a);
 if(type==='END_TURN')return endEmptyCentral(s,a);
 fail('EMPTY_CENTRAL_ACTION_UNAVAILABLE');
}
function emptyCentralLists(s,actor){
 const choices=[],unimplemented=[],add=(type,label,payload={})=>choices.push(choice(type,label,payload)),missing=(type,label,reason,payload={})=>unimplemented.push({...choice(type,label,payload),reason});
 const reason=emptyCentralContextReason(s);if(reason){missing('RESOLVE_EMPTY_CENTRAL_CONTEXT','Resolve unsupported effect or resource context',reason);return {choices,unimplemented};}
 const x=emptyCentral(s);if(!x){add('BEGIN_FIRST_CENTRAL_TURN','Begin the later own turn with central still empty');return {choices,unimplemented};}
 if(x.stage==='CHOICE'){add('SKIP_BEGINNING','Skip optional beginning view');const reason=emptyCentralDrawReason(s);if(reason)missing('DRAW_BEGINNING','View actual deck top',reason);else add('DRAW_BEGINNING','View actual deck top');}
 else if(x.stage==='PENDING'){
  const payload={cardId:x.pendingDraw.cardId};add('KEEP_DRAWN','Keep viewed card',payload);add('RETURN_DRAWN','Return same card to the same deck top',payload);
  if(!ordinary(s.cards[payload.cardId]))missing('PLAY_DRAWN','Resolve immediate drawn-card effect','EMPTY_CENTRAL_DRAWN_EFFECT_UNIMPLEMENTED',payload);
  else {const ready=emptyCentralResolve(s,{seatId:actor.seatId,payload},true).state;if(centralReason(ready,actor.seatId,payload)===null)add('PLAY_DRAWN','Play viewed ordinary card on central',{...payload,pileId:'central'});}
 }else if(emptyCentralResolved(x)){
  for(const cardId of openingZone(s,actor.seatId,'hand').cardIds){const reason=centralReason(s,actor.seatId,{cardId}),card=publicOpeningCard(s.cards[cardId]);if(reason===null)add('PLAY_FIRST_CENTRAL',`Play ${card.name} on empty central`,{cardId});else if(reason.endsWith('_UNIMPLEMENTED'))missing('PLAY_FIRST_CENTRAL',`Resolve opening use of ${card.name}`,reason,{cardId});}
  const reason=emptyCentralEndReason(s);if(reason===null)add('END_TURN',x.startingHandCount===emptyCentralCap(s,actor.seatId)?'Burn this locked turn for a hand-limit increase on your next turn':'Explicitly end this no-action turn');else if(reason.endsWith('_UNIMPLEMENTED'))missing('END_TURN','Resolve no-action turn end',reason);
 }
 return {choices,unimplemented};
}
function emptyCentralPublicFields(s,seat){
 if(s.phase!==FIRST_CENTRAL||firstCentralPasses(s).length!==2)return {};
 const x=emptyCentral(s),turn=firstCentralTurn(s);
 return {turnNumber:turn.turnNumber,ownTurnsBySeat:turn.ownTurnsBySeat,beginningStage:x?.stage??'AWAITING_BEGIN',bonusDrawRemaining:0,effectiveHandLimitsBySeat:Object.fromEntries(s.seatOrder.map(id=>[id,emptyCentralCap(s,id)])),pendingDraw:x?.pendingDraw?.seatId===seat?{...publicOpeningCard(s.cards[x.pendingDraw.cardId]),stage:'BEGINNING'}:null};
}

function firstCentralPasses(s){return q(s).firstCentralPasses??[];}
function firstCentralTurn(s){
 const count=firstCentralPasses(s).length+(emptyCentral(s)?.passes.length??0),order=o(s).turnOrder;
 return {turnNumber:count+1,seatId:order[count%order.length],ownTurnsBySeat:Object.fromEntries(order.map((seat,index)=>[seat,Math.floor((count+2-index)/order.length)]))};
}
function assertFirstCentralPassRecord(s){
 assertEmptyCentralRecord(s);const x=q(s);if(!own(x,'firstCentralPasses'))return;
 const passes=x.firstCentralPasses,order=o(s).turnOrder;
 inv(Array.isArray(passes)&&passes.length>=1&&passes.length<=2&&order.length===2&&passes.every((seat,index)=>seat===order[index]),'EXACT_FIRST_CENTRAL_PASS_HISTORY');
 inv(!OPENING_PHASES.has(s.phase),'NO_PREMATURE_FIRST_CENTRAL_PASSES');
 if(s.phase!==FIRST_CENTRAL){
  inv(passes.length===1||(passes.length===2&&!!emptyCentral(s)),'LATER_EMPTY_CENTRAL_CONTINUATION_RETAINED');
  const c=s.rules.continuation,t=c?.turnNumber,check=s.rules.check;
  inv(Number.isSafeInteger(t)&&t>=passes.length+1&&s.activeSeatId===order[(t-1)%order.length],'PRESERVED_FIRST_CENTRAL_TURN_SEQUENCE');
  inv(order.every((seat,index)=>check?.ownTurnsBySeat?.[seat]===Math.floor((t+1-index)/order.length)),'PRESERVED_FIRST_CENTRAL_OWN_TURNS');
 }
}
function firstCentralPassReason(s,seatId){
 if(seatId!==s.activeSeatId)return 'NOT_ACTIVE_PLAYER';
 if(firstCentralPasses(s).length===2)return 'LATER_OWN_TURN_EMPTY_CENTRAL_UNIMPLEMENTED';
 const known=['opening','setupBridge','normalActionRemaining','handZoneIdsBySeat','eligiblePileIdsBySeat','piles'];
 if(Object.keys(s.rules).some(key=>!known.includes(key))||!exact(q(s),['gameId','gameWinTarget','interpretation','seedCardIdsBySeat','personalPileIdsBySeat','centralPileId',...(own(q(s),'firstCentralPasses')?['firstCentralPasses']:[])])||Object.values(s.rules.piles).some(p=>!exact(p,['zoneId','kind','ownerSeatId','leadCardId','leadSeatId','access'])))return 'FIRST_CENTRAL_PASS_CONTEXT_UNIMPLEMENTED';
 const hand=openingZone(s,seatId,'hand').cardIds;
 if(!hand.every(id=>ordinary(s.cards[id])))return 'FIRST_CENTRAL_PASS_ACTION_COVERAGE_UNIMPLEMENTED';
 if(hand.some(cardId=>centralReason(s,seatId,{cardId})===null))return 'FIRST_CENTRAL_PLAY_AVAILABLE';
 return null;
}
function passFirstCentral(s,a){
 assertSetupBridgeState(s);
 if(s.phase!==FIRST_CENTRAL)fail('FIRST_CENTRAL_PASS_UNAVAILABLE');
 if(!exact(a.payload))fail('EMPTY_PAYLOAD_REQUIRED');
 const reason=firstCentralPassReason(s,a.seatId);
 if(reason){if(reason.endsWith('_UNIMPLEMENTED'))unavailable(reason);fail(reason);}
 const n=structuredClone(s);q(n).firstCentralPasses=[...firstCentralPasses(s),a.seatId];n.activeSeatId=firstCentralTurn(n).seatId;
 return {state:n,events:[{type:'FIRST_CENTRAL_PASSED',payload:{seatId:a.seatId,nextSeatId:n.activeSeatId,completedOwnTurn:1,nextPhase:FIRST_CENTRAL,laterTurnContinuationPending:firstCentralPasses(n).length===2}}]};
}

function assertFirstCentralState(s){
 if(emptyCentral(s))return assertEmptyCentralState(s);
 assertBaseInvariants(s);assertFullCoreProfile(s);setupRecords(s);
 inv(s.lifecycle==='GENESIS'&&s.result===null,'FIRST_CENTRAL_NOT_ESTABLISHED_OR_TERMINAL');
 inv(s.activeSeatId===firstCentralTurn(s).seatId,'PASS_HISTORY_DETERMINES_CENTRAL_ACTOR');
 inv(s.rules.normalActionRemaining===1,'UNSPENT_FIRST_NORMAL_ACTION');
 inv(s.rules.scope===undefined&&s.rules.check===undefined&&s.rules.continuation===undefined,'NO_PREMATURE_NORMAL_OR_CHECK_STATE');
 inv(q(s).firstCentralCardId===undefined&&q(s).firstCentralSeatId===undefined,'NO_PRETEND_FIRST_CENTRAL_PLACEMENT');
 for(const seat of s.seatOrder){
  inv(openingZone(s,seat,'hand').cardIds.length===5+firstHandBonus(s,seat)&&openingZone(s,seat,'deck').cardIds.length===37-firstHandBonus(s,seat),'EXACT_HAND_AND_DECK_AFTER_TWO_SEEDS');
  const p=s.rules.piles[q(s).personalPileIdsBySeat[seat]],z=s.zones[p.zoneId];
  inv(z.cardIds.length===1&&p.leadCardId===q(s).seedCardIdsBySeat[seat]&&p.leadSeatId===seat&&p.access==='OPEN','EXACT_ACTUAL_PERSONAL_LEAD');
 }
 const central=s.rules.piles.central;
 inv(s.zones[central.zoneId].cardIds.length===0&&central.leadCardId===null&&central.leadSeatId===null&&central.access==='OPEN','EMPTY_CENTRAL_WITHOUT_FAKE_LEAD');
 inv(s.zones['pending-draw'].cardIds.length===0,'NO_PREMATURE_DRAW');
}
function assertSetupBridgeState(s){
 profile(s);
 if(OPENING_PHASES.has(s.phase)){
  assertOpeningState(s);
  inv(q(s).seedCardIdsBySeat===undefined&&q(s).personalPileIdsBySeat===undefined&&q(s).centralPileId===undefined,'NO_PREMATURE_SEED_RECORDS');
  inv(s.rules.piles===undefined&&s.rules.check===undefined&&s.rules.continuation===undefined,'NO_PREMATURE_DOWNSTREAM_STATE');
 }else if(s.phase===FIRST_CENTRAL)assertFirstCentralState(s);
 else {
  assertCheckState(s);assertFullCoreProfile(s);setupRecords(s);
  inv(q(s).firstCentralSeatId===firstCentralTurn(s).seatId&&s.cards[q(s).firstCentralCardId]?.ownerSeatId===q(s).firstCentralSeatId&&s.zones['central-zone'].cardIds[0]===q(s).firstCentralCardId,'ACTUAL_FIRST_CENTRAL_RETAINED');
  inv(s.rules.check.gameId===q(s).gameId&&s.rules.check.gameWinTarget===q(s).gameWinTarget,'SAME_CONFIGURED_GAME_CONTINUES');
 }
}
function reindex(s,z){z.cardIds.forEach((id,index)=>{s.cards[id].zoneId=z.zoneId;s.cards[id].orderIndex=index;});}
function move(s,id,from,to){from.cardIds.splice(from.cardIds.indexOf(id),1);to.cardIds.push(id);reindex(s,from);reindex(s,to);}
function addZone(s,zoneId,kind,ownerSeatId){inv(!own(s.zones,zoneId),'NEW_SETUP_ZONE_DISTINCT');s.zoneOrder.push(zoneId);s.zones[zoneId]={zoneId,kind,ownerSeatId,cardIds:[]};return s.zones[zoneId];}
function seed(s,a){
 assertSetupBridgeState(s);
 if(!s.seatOrder.includes(a.seatId))fail('UNKNOWN_SEAT');
 if(!exact(a.payload))fail('EMPTY_PAYLOAD_REQUIRED');
 if(s.phase!=='SETUP_PILES_PENDING')fail('PERSONAL_SETUP_UNAVAILABLE');
 if(!s.seatOrder.every(seat=>ordinary(s.cards[openingZone(s,seat,'deck').cardIds[0]])))unavailable('PREPARED_SEED_HANDLING_UNIMPLEMENTED');
 const n=structuredClone(s),r=n.rules,x=q(n);x.seedCardIdsBySeat={};x.personalPileIdsBySeat={};x.centralPileId='central';
 r.handZoneIdsBySeat=Object.fromEntries(n.seatOrder.map(seat=>[seat,openingZone(n,seat,'hand').zoneId]));
 r.eligiblePileIdsBySeat=Object.fromEntries(n.seatOrder.map(seat=>[seat,['central',...n.seatOrder.map(owner=>`${owner}-pile`)]]));
 const central=addZone(n,'central-zone','PILE',null);
 r.piles={central:{zoneId:central.zoneId,kind:'CENTRAL',ownerSeatId:null,leadCardId:null,leadSeatId:null,access:'OPEN'}};
 for(const seat of n.seatOrder){
  const deck=openingZone(n,seat,'deck'),id=deck.cardIds[0],pileId=`${seat}-pile`,z=addZone(n,`${seat}-pile-zone`,'PILE',seat);
  move(n,id,deck,z);x.seedCardIdsBySeat[seat]=id;x.personalPileIdsBySeat[seat]=pileId;
  r.piles[pileId]={zoneId:z.zoneId,kind:'PERSONAL',ownerSeatId:seat,leadCardId:id,leadSeatId:seat,access:'OPEN'};
 }
 addZone(n,'pending-draw','PENDING_DRAW',null);r.normalActionRemaining=1;n.phase=FIRST_CENTRAL;n.activeSeatId=o(n).turnOrder[0];
 return {state:n,events:[{type:'PERSONAL_PILES_SETUP',payload:{seeds:n.seatOrder.map(seatId=>({seatId,pileId:x.personalPileIdsBySeat[seatId],cardId:x.seedCardIdsBySeat[seatId]})),nextPhase:FIRST_CENTRAL}}]};
}
function centralReason(s,seatId,payload){
 if(seatId!==s.activeSeatId)return 'NOT_ACTIVE_PLAYER';
 if(firstCentralPasses(s).length===2){const reason=emptyCentralPlayReason(s);if(reason)return reason;}
 if(!exact(payload,['cardId'])||typeof payload.cardId!=='string')return 'EXACT_OWN_CARD_REQUIRED';
 const card=s.cards[payload.cardId],hand=openingZone(s,seatId,'hand');
 if(!card||card.ownerSeatId!==seatId||card.zoneId!==hand.zoneId||!hand.cardIds.includes(payload.cardId))return 'CARD_NOT_IN_OWN_HAND';
 if(!ordinary(card))return 'FIRST_CENTRAL_COMPATIBILITY_UNIMPLEMENTED';
 if(!s.seatOrder.some(owner=>{const lead=s.cards[s.rules.piles[q(s).personalPileIdsBySeat[owner]].leadCardId];return ordinary(lead)&&(Math.abs(lead.number-card.number)<=1||lead.rank===card.rank);}))return 'FIRST_CENTRAL_INCOMPATIBLE';
 return null;
}
function firstCentral(s,a){
 assertSetupBridgeState(s);
 if(s.phase!==FIRST_CENTRAL)fail('FIRST_CENTRAL_UNAVAILABLE');
 const reason=centralReason(s,a.seatId,a.payload);
 if(reason){if(reason.endsWith('_UNIMPLEMENTED'))unavailable(reason);fail(reason);}
 const n=structuredClone(s),r=n.rules,x=q(n),cardId=a.payload.cardId,pile=r.piles.central;
 move(n,cardId,openingZone(n,a.seatId,'hand'),n.zones[pile.zoneId]);pile.leadCardId=cardId;pile.leadSeatId=a.seatId;
 x.firstCentralCardId=cardId;x.firstCentralSeatId=a.seatId;if(emptyCentral(n))emptyCentral(n).stage='PLACED';
 r.scope='ESTABLISHED_NUMBERED_NORMAL_ACTION';r.normalActionRemaining=0;
 r.continuation={deckZoneIdsBySeat:Object.fromEntries(n.seatOrder.map(seat=>[seat,openingZone(n,seat,'deck').zoneId])),pendingDrawZoneId:'pending-draw',effectiveHandLimitsBySeat:Object.fromEntries(n.seatOrder.map(seat=>[seat,emptyCentralCap(n,seat)])),bonusDrawRemaining:1,pendingDraw:null,obligations:[],tokens:[],turnNumber:firstCentralTurn(n).turnNumber};
 r.check={gameId:x.gameId,gameWinTarget:x.gameWinTarget,ownTurnsBySeat:firstCentralTurn(n).ownTurnsBySeat,gameWinsBySeat:Object.fromEntries(n.seatOrder.map(seat=>[seat,0])),gameLossesBySeat:Object.fromEntries(n.seatOrder.map(seat=>[seat,0])),intentsBySeat:Object.fromEntries(n.seatOrder.map(seat=>[seat,null])),firstGameplayActionTaken:true,controlledCardIds:[],effectResponseClear:true,gameResult:null,matchWinnerSeatId:null};
 n.lifecycle='ACTIVE';n.phase='BONUS_DRAW_CHOICE';
 return {state:n,events:[{type:'FIRST_CENTRAL_PLACED',payload:{seatId:a.seatId,cardId,pileId:'central',priorLeadCardId:null,nextPhase:n.phase}},{type:'BONUS_DRAW_EARNED',payload:{seatId:a.seatId,count:1,optional:true}}]};
}
function openingAction(type){return (s,a)=>{assertSetupBridgeState(s);if(!OPENING_PHASES.has(s.phase)||s.phase==='SETUP_PILES_PENDING')fail('OPENING_ACTION_UNAVAILABLE');return opening.actions[type](s,a);};}
function checkAction(type){return (s,a)=>{assertSetupBridgeState(s);if(s.phase===FIRST_CENTRAL&&firstCentralPasses(s).length===2)return emptyCentralAction(s,a,type);if(OPENING_PHASES.has(s.phase)||s.phase===FIRST_CENTRAL)unavailable('FIRST_CENTRAL_CONTINUATION_UNIMPLEMENTED');const r=check.actions[type](s,a);if(type==='END_TURN'&&lockedHandGrowth(r.state))r.events.push(...refreshLockedHandGrowth(r.state));return r;};}
const choice=(type,label,payload={})=>({id:JSON.stringify([type,payload]),label,type,payload});
function lists(args){
 const {state:s,actor}=args;assertSetupBridgeState(s);if(!audience(args))return {choices:[],unimplemented:[]};
 if(OPENING_PHASES.has(s.phase)){
  if(s.phase==='SETUP_PILES_PENDING')return {choices:[choice('SETUP_PERSONAL_PILES','Establish both personal piles from the agreed prepared deck tops')],unimplemented:[]};
  return {choices:opening.choicesForState(args),unimplemented:opening.unimplementedForState(args)};
 }
 if(s.phase!==FIRST_CENTRAL)return {choices:check.choicesForState(args),unimplemented:check.unimplementedForState(args)};
 const choices=[],unimplemented=[];if(actor.seatId!==s.activeSeatId)return {choices,unimplemented};
 if(firstCentralPasses(s).length===2)return emptyCentralLists(s,actor);
 const passReason=firstCentralPassReason(s,actor.seatId);
 if(passReason===null)choices.push(choice('PASS_FIRST_CENTRAL','Pass this first own turn: no ordinary central play is available'));
 else if(passReason.endsWith('_UNIMPLEMENTED'))unimplemented.push({...choice('PASS_FIRST_CENTRAL','Resolve possible Special or effect actions before assessing an opening pass'),reason:passReason});
 for(const cardId of openingZone(s,actor.seatId,'hand').cardIds){
  const card=publicOpeningCard(s.cards[cardId]),payload={cardId},reason=centralReason(s,actor.seatId,payload);
  if(reason===null)choices.push(choice('PLAY_FIRST_CENTRAL',`Play ${card.name} (#${card.number}) on the empty central pile`,payload));
  else if(reason!=='FIRST_CENTRAL_INCOMPATIBLE')unimplemented.push({...choice('PLAY_FIRST_CENTRAL',`Opening use of ${card.name} is outside the supported ordinary number-or-rank compatibility with either actual personal lead`,payload),reason});
 }
 return {choices,unimplemented};
}
function publicView(args){
 const {state:s,actor}=args;assertSetupBridgeState(s);if(!audience(args))throw Error('Actor audience required');
 if(OPENING_PHASES.has(s.phase))return {...opening.publicViewForState(args),implementationScope:'PARTIAL_PREPARED_SETUP_BRIDGE',setupInterpretation:INTERPRETATION};
 const v=s.phase===FIRST_CENTRAL?{revision:s.revision,phase:s.phase,activeSeatId:s.activeSeatId,normalActionRemaining:s.rules.normalActionRemaining,ownHand:openingZone(s,actor.seatId,'hand').cardIds.map(id=>publicOpeningCard(s.cards[id])),piles:Object.entries(s.rules.piles).map(([pileId,p])=>({pileId,kind:p.kind,ownerSeatId:p.ownerSeatId,leadSeatId:p.leadSeatId,lead:p.leadCardId===null?null:publicOpeningCard(s.cards[p.leadCardId]),access:p.access}))}:check.publicViewForState(args);
 return {...v,...emptyCentralPublicFields(s,actor.seatId),...lockedHandPublicFields(s),phase:s.phase,revision:s.revision,scope:'PARTIAL_PREPARED_SETUP_BRIDGE',implementationScope:'PARTIAL_PREPARED_SETUP_BRIDGE',setupInterpretation:INTERPRETATION,continuationImplemented:false,pilesInitialized:true,turnOrder:[...o(s).turnOrder],deckCountsBySeat:Object.fromEntries(s.seatOrder.map(seat=>[seat,openingZone(s,seat,'deck').cardIds.length])),handCountsBySeat:Object.fromEntries(s.seatOrder.map(seat=>[seat,openingZone(s,seat,'hand').cardIds.length])),publicSetupSeeds:s.seatOrder.map(seatId=>({seatId,pileId:q(s).personalPileIdsBySeat[seatId],card:publicOpeningCard(s.cards[q(s).seedCardIdsBySeat[seatId]])}))};
}
const setupBridgeRuleset=Object.freeze({
 id:SETUP_BRIDGE_RULESET_ID,version:SETUP_BRIDGE_RULESET_VERSION,
 actions:Object.freeze({...Object.fromEntries(Object.keys(opening.actions).map(type=>[type,openingAction(type)])),SETUP_PERSONAL_PILES:seed,PLAY_FIRST_CENTRAL:firstCentral,PASS_FIRST_CENTRAL:passFirstCentral,BEGIN_FIRST_CENTRAL_TURN:beginEmptyCentral,...Object.fromEntries(Object.keys(check.actions).map(type=>[type,checkAction(type)]))}),
 assertInvariants:assertSetupBridgeState,deriveFacts:({events})=>events.map(event=>({type:event.type,...event.payload})),
 choicesForState:args=>lists(args).choices,unimplementedForState:args=>lists(args).unimplemented,publicViewForState:publicView
});

return Object.freeze({SETUP_BRIDGE_RULESET_ID,SETUP_BRIDGE_RULESET_VERSION,assertSetupBridgeState,setupBridgeRuleset});
})();
const original=B8.setupBridgeRuleset;
return Object.freeze({...original,publicViewForState:args=>({...original.publicViewForState(args),firstCentralCoverage:'ORDINARY_EQUAL_ADJACENT_OR_EXACT_RANK_EITHER_ACTUAL_PERSONAL_LEAD',firstHandBonusCoverage:'FIRST_CANDIDATE_OPTIONAL_BLIND_TOP_ONE',firstHandBonusTakenBySeat:Object.fromEntries(args.state.seatOrder.map(seat=>[seat,firstHandBonus(args.state,seat)===1]))})});
})()
);
const C0=(()=>{
const ERROR = Object.freeze({
  INVALID_ENVELOPE: "INVALID_ENVELOPE",
  UNKNOWN_ACTION: "UNKNOWN_ACTION",
  ACTION_NOT_LEGAL: "ACTION_NOT_LEGAL",
  REVISION_MISMATCH: "REVISION_MISMATCH",
  DUPLICATE_ACTION: "DUPLICATE_ACTION",
  OPERATOR_EPOCH_STALE: "OPERATOR_EPOCH_STALE",
  HOST_LEASE_INVALID: "HOST_LEASE_INVALID",
  RULESET_UNAVAILABLE: "RULESET_UNAVAILABLE",
  RULE_PROFILE_MISMATCH: "RULE_PROFILE_MISMATCH",
  INVARIANT_FAILED: "INVARIANT_FAILED"
});

class ProtocolError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "ProtocolError";
    this.code = code;
    this.details = details;
  }
}

return Object.freeze({ERROR,ProtocolError});
})();
const C1=(()=>{
const {ProtocolError,ERROR}=C0;

const ACTION='RETURN_EXCESS_FUSION';
const hand=(s,seat)=>s.zones[s.rules.handZoneIdsBySeat[seat]];
const deck=(s,seat)=>s.zones[s.rules.continuation.deckZoneIdsBySeat[seat]];
const ordinaryIds=(s,seat)=>hand(s,seat).cardIds.filter(id=>s.cards[id].kind==='FUSION_LORD');
const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;

function fail(reason){
 throw new ProtocolError(reason.endsWith('_UNIMPLEMENTED')?'IMPLEMENTATION_UNAVAILABLE':ERROR.ACTION_NOT_LEGAL,{reason});
}

function availability(s,seat){
 if(seat!==s.activeSeatId)return 'NOT_ACTIVE_PLAYER';
 if(s.lifecycle!=='ACTIVE'||s.result!==null||s.phase!=='END_READY')return 'FUSION_CLEANUP_WINDOW_UNAVAILABLE';
 const c=s.rules.continuation,x=s.rules.check;
 if(!c||s.rules.normalActionRemaining!==0||c.bonusDrawRemaining!==0||c.pendingDraw!==null||
    !s.zones[c.pendingDrawZoneId]||s.zones[c.pendingDrawZoneId].cardIds.length)return 'FUSION_CLEANUP_CONTEXT_UNIMPLEMENTED';
 if(c.obligations.length)return 'CONTEXT_CONTINUATION_UNIMPLEMENTED';
 if(x&&(!x.effectResponseClear||x.controlledCardIds.length||x.gameResult!==null||x.matchWinnerSeatId!==null))return 'CHECK_CONTEXT_UNIMPLEMENTED';
 if(c.tokens.some(token=>!['FUSION','GAME_ON'].includes(token.kind)))return 'TOKEN_EXPIRY_UNIMPLEMENTED';
 const count=ordinaryIds(s,seat).length;
 if(count>2)return 'MULTIPLE_FUSION_RETURN_ORDER_UNIMPLEMENTED';
 if(count!==2)return 'EXACT_TWO_ORDINARY_FUSIONS_REQUIRED';
 return null;
}

function exactCard(payload){
 return payload&&typeof payload==='object'&&!Array.isArray(payload)&&Reflect.ownKeys(payload).length===1&&
  Object.hasOwn(payload,'cardId')&&typeof payload.cardId==='string'&&payload.cardId.length>0;
}

function createFusionCleanupRuleset(base){
 if(!base||typeof base.assertInvariants!=='function'||typeof base.choicesForState!=='function'||
    typeof base.unimplementedForState!=='function'||typeof base.publicViewForState!=='function'||
    typeof base.deriveFacts!=='function'||typeof base.actions?.END_TURN!=='function')throw new TypeError('EXPLICIT_BASE_RULESET_REQUIRED');
 if(Object.hasOwn(base.actions,ACTION))throw new TypeError('FUSION_CLEANUP_ALREADY_IMPLEMENTED');
 const cleanup=(s,a)=>{
  base.assertInvariants(s);
  const reason=availability(s,a.seatId);if(reason)fail(reason);
  if(!exactCard(a.payload))fail('EXACT_FUSION_CARD_REQUIRED');
  const id=a.payload.cardId,card=Object.hasOwn(s.cards,id)?s.cards[id]:null,from=hand(s,a.seatId);
  if(!card||card.ownerSeatId!==a.seatId||card.zoneId!==from.zoneId||!from.cardIds.includes(id))fail('CARD_NOT_IN_OWN_HAND');
  if(card.kind!=='FUSION_LORD')fail('CARD_NOT_ORDINARY_FUSION');
  const n=structuredClone(s),source=hand(n,a.seatId),target=deck(n,a.seatId);
  source.cardIds.splice(source.cardIds.indexOf(id),1);target.cardIds.unshift(id);
  for(const z of [source,target])z.cardIds.forEach((cid,index)=>{n.cards[cid].zoneId=z.zoneId;n.cards[cid].orderIndex=index;});
  base.assertInvariants(n);
  return {state:n,events:[{type:'FUSION_EXCESS_RETURNED',payload:{seatId:a.seatId,count:1}}]};
 };
 const end=(s,a,context)=>{
  base.assertInvariants(s);
  const empty=a.payload&&typeof a.payload==='object'&&!Array.isArray(a.payload)&&Reflect.ownKeys(a.payload).length===0;
  if(empty&&availability(s,a.seatId)===null)fail('FUSION_CLEANUP_REQUIRED');
  return base.actions.END_TURN(s,a,context);
 };
 return Object.freeze({...base,
  actions:Object.freeze({...base.actions,END_TURN:end,[ACTION]:cleanup}),
  unimplementedForState:args=>{
   base.assertInvariants(args.state);
   const missing=base.unimplementedForState(args);
   if(!audience(args)||availability(args.state,args.actor.seatId)!==null)return missing;
   return missing.filter(item=>!(item.type==='END_TURN'&&item.reason==='EXCESS_FUSION_CLEANUP_UNIMPLEMENTED'));
  },
  choicesForState:args=>{
   base.assertInvariants(args.state);
   const choices=base.choicesForState(args);
   if(!audience(args)||availability(args.state,args.actor.seatId)!==null)return choices;
   return [...choices,...ordinaryIds(args.state,args.actor.seatId).map(cardId=>{
    const payload={cardId};
    return {id:JSON.stringify([ACTION,payload]),label:`Return ${args.state.cards[cardId].name} face down to the top of your deck`,type:ACTION,payload};
   })];
  }
 });
}

return Object.freeze({createFusionCleanupRuleset});
})();
return C1.createFusionCleanupRuleset(cleanupBase);
})());
const {ERROR,ProtocolError}=(()=>{const ERROR = Object.freeze({
  INVALID_ENVELOPE: "INVALID_ENVELOPE",
  UNKNOWN_ACTION: "UNKNOWN_ACTION",
  ACTION_NOT_LEGAL: "ACTION_NOT_LEGAL",
  REVISION_MISMATCH: "REVISION_MISMATCH",
  DUPLICATE_ACTION: "DUPLICATE_ACTION",
  OPERATOR_EPOCH_STALE: "OPERATOR_EPOCH_STALE",
  HOST_LEASE_INVALID: "HOST_LEASE_INVALID",
  RULESET_UNAVAILABLE: "RULESET_UNAVAILABLE",
  RULE_PROFILE_MISMATCH: "RULE_PROFILE_MISMATCH",
  INVARIANT_FAILED: "INVARIANT_FAILED"
});

class ProtocolError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "ProtocolError";
    this.code = code;
    this.details = details;
  }
}

return {ERROR,ProtocolError};})();
const {numberedDefinition,publicOpeningCard}=(()=>{// Core Rulebook v1.1 §6, native indexes 4771–5221; manual §150.1.
// This is the full numbered catalog, not a smaller replacement deck.
const entries = [
 ['Beginning as Unity',1],['Division',1],['Core',2],['Dirt',2],['Fool',0],
 ['Priest',1],['Wizard',6],['Demon Queen',3],['Evil Emperor',3],['Comfy Chair',1],
 ['Lovers',1],['Chariot',2],['Strength',3],['Hermit',6],['Wheel of Fortune',6],
 ['Justice',6],['Sacrifice',0],['Death',6],['Balance',5],['Warlord',4],
 ['Tower',3],['Star',2],['Moon',2],['Sun',4],['Judgment',2],['World',3],
 ['Knight',4],['Commander',4],['Ace',6]
];
const NUMBERED_MANIFEST = Object.freeze(entries.map(([name,rank],i)=>Object.freeze({
 number:i+1,name,rank,effect:i===14?'WHEEL_CONTINUATION':null
})));
function numberedDefinition(card){
 if(card?.kind!=='NUMBERED'||!Number.isInteger(card.number))return null;
 const definition=NUMBERED_MANIFEST[card.number-1];
 return definition&&card.rank===definition.rank?definition:null;
}

function publicOpeningCard(card){const d=numberedDefinition(card);return {cardId:card.matchCardId,kind:card.kind,name:d?.name??card.name,number:d?.number??null,rank:d?.rank??null,suit:card.suit,variant:card.kind==='NUMBERED'?null:card.variant};}
return {numberedDefinition,publicOpeningCard};})();
/** Internal pure accounting only. Does not draw, expose a view or assign a loss. */
function scanOrderCandidate({state,seatId,previouslyEncounteredCardIds}={}){
 base.assertInvariants(state);
 if(!state.seatOrder.includes(seatId)||!Array.isArray(previouslyEncounteredCardIds)||new Set(previouslyEncounteredCardIds).size!==previouslyEncounteredCardIds.length||previouslyEncounteredCardIds.some(id=>typeof id!=='string'||state.cards[id]?.ownerSeatId!==seatId))throw new TypeError('Explicit own-seat encounter ledger required');
 const zoneId=state.rules.opening.zoneIdsBySeat?.[seatId]?.deck,deck=state.zones[zoneId];
 if(!deck||deck.kind!=='DECK'||deck.ownerSeatId!==seatId||deck.cardIds.some(id=>state.cards[id]?.ownerSeatId!==seatId))throw new TypeError('Actual owned deck required');
 const seen=new Set(previouslyEncounteredCardIds),prefix=[];
 for(const id of deck.cardIds){
  if(seen.has(id))return Object.freeze({status:'recycling-required',seatId,encounteredBeforeRecycle:Object.freeze(prefix),firstRecycledCardId:id});
  seen.add(id);prefix.push(id);
  const definition=numberedDefinition(state.cards[id]);
  if(definition)return Object.freeze({status:'fresh-numbered-candidate',seatId,encounteredCardIds:Object.freeze(prefix),skippedCardIds:Object.freeze(prefix.slice(0,-1)),numberedCardId:id,number:definition.number});
 }
 return Object.freeze({status:'no-fresh-numbered-candidate',seatId,encounteredCardIds:Object.freeze(prefix)});
}

const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function bad(name){throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function fail(reason){throw new ProtocolError(ERROR.ACTION_NOT_LEGAL,{reason});}
function validateHistory(s){
 const r=s.rules.opening;if(!Object.hasOwn(r,'orderTieHistory'))return;
 if(!Array.isArray(r.orderTieHistory)||r.orderTieHistory.length<1)bad('EXPLICIT_COMPLETED_ORDER_TIES');
 const seen=Object.fromEntries(s.seatOrder.map(seat=>[seat,new Set()]));
 for(const round of r.orderTieHistory){
  if(!exact(round,s.seatOrder))bad('EXACT_ORDER_TIE_SEATS');const values=[];
  for(const seat of s.seatOrder){const reveal=round[seat];if(!exact(reveal,['numberedCardId','encounteredCardIds'])||!Array.isArray(reveal.encounteredCardIds)||!reveal.encounteredCardIds.length||reveal.encounteredCardIds.at(-1)!==reveal.numberedCardId)bad('ACTUAL_COMPLETED_TIE_REVEAL');
   for(const[idIndex,id]of reveal.encounteredCardIds.entries()){const card=s.cards[id];if(!card||card.ownerSeatId!==seat||seen[seat].has(id))bad('FRESH_OWN_ORDER_HISTORY');seen[seat].add(id);if(idIndex<reveal.encounteredCardIds.length-1&&card.kind==='NUMBERED')bad('SKIP_ONLY_NONNUMBERED');}
   const def=numberedDefinition(s.cards[reveal.numberedCardId]);if(!def)bad('NUMBERED_TIE_CANDIDATE');values.push(def.number);
  }
  if(values.some(n=>n!==values[0]))bad('ONLY_TIED_ROUNDS_CONTINUE');
 }
 for(const seat of s.seatOrder)for(const id of r.revealsBySeat[seat]?.encounteredCardIds??[])if(seen[seat].has(id))bad('RECYCLED_ORDER_OUTCOME_NOT_IMPLEMENTED');
}
/** Unbundled source candidate. Caller must capture/version before runtime activation. */
function createOrderTieRuleset(base){
 if(!base?.actions?.ORDER_REVEAL||typeof base.assertInvariants!=='function')throw new TypeError('Existing opening rules required');
 const assertInvariants=s=>{base.assertInvariants(s);validateHistory(s);};
 const actions=Object.fromEntries(Object.entries(base.actions).map(([type,fn])=>[type,(s,a)=>{assertInvariants(s);if(type==='ORDER_REVEAL'&&s.phase==='ORDER_REVEAL'&&s.seatOrder.includes(a.seatId)&&!s.rules.opening.revealsBySeat[a.seatId]){
  const ledger=(s.rules.opening.orderTieHistory??[]).flatMap(round=>round[a.seatId].encounteredCardIds),plan=scanOrderCandidate({state:s,seatId:a.seatId,previouslyEncounteredCardIds:ledger});
  if(plan.status!=='fresh-numbered-candidate')throw new ProtocolError('IMPLEMENTATION_UNAVAILABLE',{reason:'ORDER_RECYCLING_OUTCOME_UNIMPLEMENTED'});
  const result=fn(s,a);if(!same(result.state.rules.opening.revealsBySeat[a.seatId]?.encounteredCardIds,plan.encounteredCardIds))bad('ORDER_SCAN_EXECUTION_MATCH');assertInvariants(result.state);return result;
 }const result=fn(s,a);assertInvariants(result.state);return result;} ]));
 actions.CONTINUE_ORDER_TIE=(s,a)=>{assertInvariants(s);if(!s.seatOrder.includes(a.seatId))fail('UNKNOWN_SEAT');if(!exact(a.payload,[]))fail('EMPTY_PAYLOAD_REQUIRED');if(s.phase!=='ORDER_TIE_UNIMPLEMENTED')fail('ORDER_TIE_NOT_PENDING');const n=structuredClone(s),r=n.rules.opening;r.orderTieHistory=[...(r.orderTieHistory??[]),structuredClone(r.revealsBySeat)];r.revealsBySeat=Object.fromEntries(n.seatOrder.map(seat=>[seat,null]));n.phase='ORDER_REVEAL';n.activeSeatId=null;assertInvariants(n);return{state:n,events:[{type:'ORDER_TIE_CONTINUED',payload:{round:r.orderTieHistory.length+1,seatIds:[...n.seatOrder]}}]};};
 const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;
 const {bundleHash:priorCaptureIdentity,...baseWithoutCaptureIdentity}=base;
 const lists=args=>{
  assertInvariants(args.state);
  const choices=base.choicesForState(args),unimplemented=base.unimplementedForState(args).filter(c=>c.type!=='CONTINUE_ORDER_TIE');
  if(!audience(args))return {choices,unimplemented};
  const s=args.state,seatId=args.actor.seatId;
  if(s.phase==='ORDER_TIE_UNIMPLEMENTED')return {choices:[...choices,{id:'CONTINUE_ORDER_TIE',label:'Continue the tied order comparison with the next cards',type:'CONTINUE_ORDER_TIE',payload:{}}],unimplemented};
  const reveal=choices.find(c=>c.type==='ORDER_REVEAL');
  if(s.phase==='ORDER_REVEAL'&&reveal){
   const ledger=(s.rules.opening.orderTieHistory??[]).flatMap(round=>round[seatId].encounteredCardIds);
   const plan=scanOrderCandidate({state:s,seatId,previouslyEncounteredCardIds:ledger});
   if(plan.status!=='fresh-numbered-candidate')return {choices:choices.filter(c=>c.type!=='ORDER_REVEAL'),unimplemented:[...unimplemented,{...reveal,reason:'ORDER_RECYCLING_OUTCOME_UNIMPLEMENTED'}]};
  }
  return {choices,unimplemented};
 };
 return Object.freeze({...baseWithoutCaptureIdentity,actions:Object.freeze(actions),assertInvariants,
  choicesForState:args=>lists(args).choices,
  unimplementedForState:args=>lists(args).unimplemented,
  publicViewForState:args=>{assertInvariants(args.state);const view=base.publicViewForState(args);return{...view,orderTieContinuationImplemented:true,completedOrderTieRounds:(args.state.rules.opening.orderTieHistory??[]).map((round,i)=>({round:i+1,reveals:args.state.seatOrder.map(seatId=>({seatId,encountered:round[seatId].encounteredCardIds.map(id=>publicOpeningCard(args.state.cards[id]))}))}))};}
 });
}

return createOrderTieRuleset(base);
})());
const {ERROR,ProtocolError}=(()=>{const ERROR = Object.freeze({
  INVALID_ENVELOPE: "INVALID_ENVELOPE",
  UNKNOWN_ACTION: "UNKNOWN_ACTION",
  ACTION_NOT_LEGAL: "ACTION_NOT_LEGAL",
  REVISION_MISMATCH: "REVISION_MISMATCH",
  DUPLICATE_ACTION: "DUPLICATE_ACTION",
  OPERATOR_EPOCH_STALE: "OPERATOR_EPOCH_STALE",
  HOST_LEASE_INVALID: "HOST_LEASE_INVALID",
  RULESET_UNAVAILABLE: "RULESET_UNAVAILABLE",
  RULE_PROFILE_MISMATCH: "RULE_PROFILE_MISMATCH",
  INVARIANT_FAILED: "INVARIANT_FAILED"
});

class ProtocolError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "ProtocolError";
    this.code = code;
    this.details = details;
  }
}

return {ERROR,ProtocolError};})();
const {numberedDefinition,publicOpeningCard}=(()=>{// Core Rulebook v1.1 §6, native indexes 4771–5221; manual §150.1.
// This is the full numbered catalog, not a smaller replacement deck.
const entries = [
 ['Beginning as Unity',1],['Division',1],['Core',2],['Dirt',2],['Fool',0],
 ['Priest',1],['Wizard',6],['Demon Queen',3],['Evil Emperor',3],['Comfy Chair',1],
 ['Lovers',1],['Chariot',2],['Strength',3],['Hermit',6],['Wheel of Fortune',6],
 ['Justice',6],['Sacrifice',0],['Death',6],['Balance',5],['Warlord',4],
 ['Tower',3],['Star',2],['Moon',2],['Sun',4],['Judgment',2],['World',3],
 ['Knight',4],['Commander',4],['Ace',6]
];
const NUMBERED_MANIFEST = Object.freeze(entries.map(([name,rank],i)=>Object.freeze({
 number:i+1,name,rank,effect:i===14?'WHEEL_CONTINUATION':null
})));
function numberedDefinition(card){
 if(card?.kind!=='NUMBERED'||!Number.isInteger(card.number))return null;
 const definition=NUMBERED_MANIFEST[card.number-1];
 return definition&&card.rank===definition.rank?definition:null;
}

function publicOpeningCard(card){const d=numberedDefinition(card);return {cardId:card.matchCardId,kind:card.kind,name:d?.name??card.name,number:d?.number??null,rank:d?.rank??null,suit:card.suit,variant:card.kind==='NUMBERED'?null:card.variant};}
return {numberedDefinition,publicOpeningCard};})();
const assertBaseInvariants=(()=>{
function fail(name, details = {}) {
  throw new ProtocolError(ERROR.INVARIANT_FAILED, { name, ...details });
}

// Callers supply plain expected-shape state: dense order/card arrays, string IDs,
// and own enumerable data records. This is the default no-transit structural
// slice of §139, not a complete schema, gameplay or hostile-object validator.
function assertBaseInvariants(state) {
  if (!Number.isSafeInteger(state.revision) || state.revision < 0) {
    fail("REVISION_NON_NEGATIVE_INTEGER");
  }
  if (!Number.isSafeInteger(state.logicalTime) || state.logicalTime < 0) {
    fail("LOGICAL_TIME_NON_NEGATIVE_INTEGER");
  }
  if (new Set(state.seatOrder).size !== state.seatOrder.length) {
    fail("SEAT_ORDER_UNIQUE");
  }
  for (const seatId of state.seatOrder) {
    if (!Object.hasOwn(state.seats, seatId) || !state.seats[seatId]) {
      fail("SEAT_ORDER_REFERENCE", { seatId });
    }
  }
  // Working diagnostic completing the explicit unique-zone obligation in §96.
  if (new Set(state.zoneOrder).size !== state.zoneOrder.length) {
    fail("ZONE_ORDER_UNIQUE");
  }
  const foundCards = new Set();
  for (const zoneId of state.zoneOrder) {
    if (!Object.hasOwn(state.zones, zoneId) || !state.zones[zoneId]) {
      fail("ZONE_ORDER_REFERENCE", { zoneId });
    }
    const zone = state.zones[zoneId];
    zone.cardIds.forEach((cardId, orderIndex) => {
      if (!Object.hasOwn(state.cards, cardId) || !state.cards[cardId]) {
        fail("ZONE_CARD_REFERENCE", { cardId });
      }
      const card = state.cards[cardId];
      if (foundCards.has(cardId)) {
        fail("CARD_IN_EXACTLY_ONE_ZONE", { cardId });
      }
      foundCards.add(cardId);
      if (card.zoneId !== zoneId || card.orderIndex !== orderIndex) {
        fail("CARD_ZONE_ORDER_AGREEMENT", { cardId });
      }
    });
  }
  if (foundCards.size !== Object.keys(state.cards).length) {
    fail("ALL_CARDS_IN_ZONE");
  }
}

return assertBaseInvariants;})();
/** Internal pure accounting only. Does not draw, expose a view or assign a loss. */
function scanOrderCandidate({state,seatId,previouslyEncounteredCardIds}={}){
 base.assertInvariants(state);
 if(!state.seatOrder.includes(seatId)||!Array.isArray(previouslyEncounteredCardIds)||new Set(previouslyEncounteredCardIds).size!==previouslyEncounteredCardIds.length||previouslyEncounteredCardIds.some(id=>typeof id!=='string'||state.cards[id]?.ownerSeatId!==seatId))throw new TypeError('Explicit own-seat encounter ledger required');
 const zoneId=state.rules.opening.zoneIdsBySeat?.[seatId]?.deck,deck=state.zones[zoneId];
 if(!deck||deck.kind!=='DECK'||deck.ownerSeatId!==seatId||deck.cardIds.some(id=>state.cards[id]?.ownerSeatId!==seatId))throw new TypeError('Actual owned deck required');
 const seen=new Set(previouslyEncounteredCardIds),prefix=[];
 for(const id of deck.cardIds){
  if(seen.has(id))return Object.freeze({status:'recycling-required',seatId,encounteredBeforeRecycle:Object.freeze(prefix),firstRecycledCardId:id});
  seen.add(id);prefix.push(id);
  const definition=numberedDefinition(state.cards[id]);
  if(definition)return Object.freeze({status:'fresh-numbered-candidate',seatId,encounteredCardIds:Object.freeze(prefix),skippedCardIds:Object.freeze(prefix.slice(0,-1)),numberedCardId:id,number:definition.number});
 }
 return Object.freeze({status:'no-fresh-numbered-candidate',seatId,encounteredCardIds:Object.freeze(prefix)});
}

/**
 * Internal prerequisite for recycling resolution. Inspect both owner decks at
 * one unsubmitted comparison boundary. The caller supplies the existing trusted
 * ruleset, including its history validator. Results contain private deck IDs and
 * must never be returned directly by a player endpoint. No action, movement,
 * loss, ranking, match result or request-arrival precedence is assigned here.
 */
function createOrderRoundInspector(ruleset){
 if(typeof ruleset?.assertInvariants!=='function')throw new TypeError('Existing validated order rules required');
 return state=>{
  ruleset.assertInvariants(state);
  const opening=state.rules.opening;
  if(state.phase!=='ORDER_REVEAL'||state.seatOrder.some(seat=>opening.revealsBySeat[seat]!==null))throw new TypeError('UNSUBMITTED_ORDER_ROUND_REQUIRED');
  const history=opening.orderTieHistory??[];
  const observations=Object.freeze(state.seatOrder.map(seatId=>scanOrderCandidate({state,seatId,previouslyEncounteredCardIds:history.flatMap(round=>round[seatId].encounteredCardIds)})));
  const status=observations.every(x=>x.status==='fresh-numbered-candidate')?'fresh-candidates':observations.every(x=>x.status==='recycling-required')?'simultaneous-recycling':'mixed-or-exhausted';
  return Object.freeze({round:history.length+1,status,observations});
 };
}

const PHASE='OPENING_RECYCLING_GAME_LOSS';
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const record=s=>s.rules.opening.orderRecyclingLoss;
const terminal=s=>s.phase===PHASE;
const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function fail(reason){throw new ProtocolError(ERROR.ACTION_NOT_LEGAL,{reason});}
function reindex(s,d){d.cardIds.forEach((id,i)=>{s.cards[id].zoneId=d.zoneId;s.cards[id].orderIndex=i;});}
/** Bounded initial two-player simultaneous loss only. Configured target-one losses also end the match; no winner is invented. */
function createOpeningRecyclingLossRuleset(base){
 const inspect=createOrderRoundInspector(base);
 const gameResult=s=>({type:'GAME_LOSS',gameId:s.rules.setupBridge.gameId,loserSeatIds:[...s.seatOrder]});
 const result=s=>({...gameResult(s),type:'MATCH_LOSS'});
 function beforeResult(s){
  assertBaseInvariants(s);
  const r=record(s);inv(exact(r,['plan','gameWinsBySeat','gameLossesBySeat','matchWinnerSeatId','gameResult','matchLoserSeatIds']),'EXACT_OPENING_LOSS_RECORD');
  inv(s.lifecycle==='FINAL'&&s.activeSeatId===null&&same(s.result,result(s)),'EXPLICIT_OPENING_GAME_LOSS');
  inv(same(r.gameResult,gameResult(s))&&same(r.matchLoserSeatIds,s.seatOrder)&&r.matchWinnerSeatId===null&&exact(r.gameWinsBySeat,s.seatOrder)&&exact(r.gameLossesBySeat,s.seatOrder)&&s.seatOrder.every(id=>r.gameWinsBySeat[id]===0&&r.gameLossesBySeat[id]===1),'INITIAL_SIMULTANEOUS_LOSS_COUNTERS');
  inv(!Object.hasOwn(s.rules,'check'),'NO_FABRICATED_CHECK_STATE');
  inv(exact(r.plan,['round','status','observations'])&&r.plan.status==='simultaneous-recycling'&&Array.isArray(r.plan.observations)&&r.plan.observations.length===s.seatOrder.length,'EXACT_SIMULTANEOUS_PLAN');
  const n=structuredClone(s);n.phase='ORDER_REVEAL';n.lifecycle='GENESIS';n.result=null;delete n.rules.opening.orderRecyclingLoss;
  for(const[i,seat]of n.seatOrder.entries()){
   const obs=r.plan.observations[i];inv(exact(obs,['status','seatId','encounteredBeforeRecycle','firstRecycledCardId'])&&obs.status==='recycling-required'&&obs.seatId===seat&&Array.isArray(obs.encounteredBeforeRecycle),'EXACT_RECYCLING_OBSERVATION');
   const prefix=obs.encounteredBeforeRecycle,d=n.zones[n.rules.opening.zoneIdsBySeat[seat].deck];
   inv(prefix.length<d.cardIds.length&&same(prefix,prefix.length?d.cardIds.slice(-prefix.length):[]),'SKIPPED_SPECIALS_RETURNED_ONCE');
   if(prefix.length)d.cardIds=[...d.cardIds.slice(-prefix.length),...d.cardIds.slice(0,-prefix.length)];reindex(n,d);
  }
  inv(same(inspect(n),r.plan),'ACTUAL_PRE_RESULT_ROUND_PLAN');return n;
 }
 const assertInvariants=s=>{if(terminal(s)){beforeResult(s);return;}inv(!Object.hasOwn(s.rules.opening,'orderRecyclingLoss'),'LOSS_RECORD_ONLY_IN_LOSS_PHASE');base.assertInvariants(s);};
 function planIfReady(s){if(s.phase!=='ORDER_REVEAL'||s.seatOrder.some(id=>s.rules.opening.revealsBySeat[id]!==null))return null;const p=inspect(s);return p.status==='simultaneous-recycling'?p:null;}
 const actions=Object.fromEntries(Object.entries(base.actions).map(([type,fn])=>[type,(s,a)=>{assertInvariants(s);if(terminal(s))fail('OPENING_GAME_ALREADY_LOST');const r=fn(s,a);assertInvariants(r.state);return r;}]));
 actions.RESOLVE_OPENING_RECYCLING=(s,a)=>{
  assertInvariants(s);if(!s.seatOrder.includes(a.seatId))fail('UNKNOWN_SEAT');if(!exact(a.payload,[]))fail('EMPTY_PAYLOAD_REQUIRED');if(terminal(s))fail('OPENING_GAME_ALREADY_LOST');
  const plan=planIfReady(s);if(!plan)fail('SIMULTANEOUS_OPENING_RECYCLING_NOT_READY');
  inv(!Object.hasOwn(s.rules,'check')&&s.rules.setupBridge.gameWinTarget===1,'INITIAL_SUPPORTED_OPENING_GAME');
  const n=structuredClone(s);
  for(const obs of plan.observations){const d=n.zones[n.rules.opening.zoneIdsBySeat[obs.seatId].deck],count=obs.encounteredBeforeRecycle.length;d.cardIds=[...d.cardIds.slice(count),...d.cardIds.slice(0,count)];reindex(n,d);}
  n.rules.opening.orderRecyclingLoss={plan:structuredClone(plan),gameWinsBySeat:Object.fromEntries(n.seatOrder.map(id=>[id,0])),gameLossesBySeat:Object.fromEntries(n.seatOrder.map(id=>[id,1])),matchWinnerSeatId:null,gameResult:gameResult(n),matchLoserSeatIds:[...n.seatOrder]};
  n.phase=PHASE;n.lifecycle='FINAL';n.activeSeatId=null;n.result=result(n);assertInvariants(n);
  return {state:n,events:[{type:'OPENING_RECYCLING_GAME_LOSS',payload:{gameId:n.rules.setupBridge.gameId,round:plan.round,loserSeatIds:[...n.seatOrder],reveals:plan.observations.map(x=>({seatId:x.seatId,encounteredCardIds:[...x.encounteredBeforeRecycle]}))}},{type:'OPENING_RECYCLING_MATCH_LOSS',payload:{gameId:n.rules.setupBridge.gameId,loserSeatIds:[...n.seatOrder]}}]};
 };
 function lists(args){assertInvariants(args.state);if(!audience(args))return {choices:[],unimplemented:[]};
  if(terminal(args.state))return {choices:[],unimplemented:[]};
  const choices=base.choicesForState(args),unimplemented=base.unimplementedForState(args);
  if(!planIfReady(args.state))return {choices,unimplemented};
  return {choices:[...choices,{id:'RESOLVE_OPENING_RECYCLING',type:'RESOLVE_OPENING_RECYCLING',label:'Resolve simultaneous opening recycling',payload:{}}],unimplemented:unimplemented.filter(x=>x.type!=='ORDER_REVEAL')};
 }
 const {bundleHash:oldCapture,...uncaptured}=base;
 return Object.freeze({...uncaptured,actions:Object.freeze(actions),assertInvariants,choicesForState:a=>lists(a).choices,unimplementedForState:a=>lists(a).unimplemented,
  publicViewForState:args=>{assertInvariants(args.state);if(!terminal(args.state))return base.publicViewForState(args);if(!audience(args))fail('ACTOR_AUDIENCE_REQUIRED');const s=args.state,r=record(s),v=base.publicViewForState({...args,state:beforeResult(s)});
   return {...v,phase:s.phase,lifecycle:s.lifecycle,openingGameResult:structuredClone(r.gameResult),matchResult:structuredClone(s.result),matchLoserSeatIds:[...r.matchLoserSeatIds],gameWinsBySeat:{...r.gameWinsBySeat},gameLossesBySeat:{...r.gameLossesBySeat},matchWinnerSeatId:null,publicRecyclingReveals:r.plan.observations.map(x=>({seatId:x.seatId,encountered:x.encounteredBeforeRecycle.map(id=>publicOpeningCard(s.cards[id]))}))};}
 });
}

return createOpeningRecyclingLossRuleset(base);
})());
const {ERROR,ProtocolError}=(()=>{const ERROR = Object.freeze({
  INVALID_ENVELOPE: "INVALID_ENVELOPE",
  UNKNOWN_ACTION: "UNKNOWN_ACTION",
  ACTION_NOT_LEGAL: "ACTION_NOT_LEGAL",
  REVISION_MISMATCH: "REVISION_MISMATCH",
  DUPLICATE_ACTION: "DUPLICATE_ACTION",
  OPERATOR_EPOCH_STALE: "OPERATOR_EPOCH_STALE",
  HOST_LEASE_INVALID: "HOST_LEASE_INVALID",
  RULESET_UNAVAILABLE: "RULESET_UNAVAILABLE",
  RULE_PROFILE_MISMATCH: "RULE_PROFILE_MISMATCH",
  INVARIANT_FAILED: "INVARIANT_FAILED"
});

class ProtocolError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "ProtocolError";
    this.code = code;
    this.details = details;
  }
}

return {ERROR,ProtocolError};})();
const {numberedDefinition,publicOpeningCard}=(()=>{// Core Rulebook v1.1 §6, native indexes 4771–5221; manual §150.1.
// This is the full numbered catalog, not a smaller replacement deck.
const entries = [
 ['Beginning as Unity',1],['Division',1],['Core',2],['Dirt',2],['Fool',0],
 ['Priest',1],['Wizard',6],['Demon Queen',3],['Evil Emperor',3],['Comfy Chair',1],
 ['Lovers',1],['Chariot',2],['Strength',3],['Hermit',6],['Wheel of Fortune',6],
 ['Justice',6],['Sacrifice',0],['Death',6],['Balance',5],['Warlord',4],
 ['Tower',3],['Star',2],['Moon',2],['Sun',4],['Judgment',2],['World',3],
 ['Knight',4],['Commander',4],['Ace',6]
];
const NUMBERED_MANIFEST = Object.freeze(entries.map(([name,rank],i)=>Object.freeze({
 number:i+1,name,rank,effect:i===14?'WHEEL_CONTINUATION':null
})));
function numberedDefinition(card){
 if(card?.kind!=='NUMBERED'||!Number.isInteger(card.number))return null;
 const definition=NUMBERED_MANIFEST[card.number-1];
 return definition&&card.rank===definition.rank?definition:null;
}

function publicOpeningCard(card){const d=numberedDefinition(card);return {cardId:card.matchCardId,kind:card.kind,name:d?.name??card.name,number:d?.number??null,rank:d?.rank??null,suit:card.suit,variant:card.kind==='NUMBERED'?null:card.variant};}
return {numberedDefinition,publicOpeningCard};})();
const assertBaseInvariants=(()=>{
function fail(name, details = {}) {
  throw new ProtocolError(ERROR.INVARIANT_FAILED, { name, ...details });
}

// Callers supply plain expected-shape state: dense order/card arrays, string IDs,
// and own enumerable data records. This is the default no-transit structural
// slice of §139, not a complete schema, gameplay or hostile-object validator.
function assertBaseInvariants(state) {
  if (!Number.isSafeInteger(state.revision) || state.revision < 0) {
    fail("REVISION_NON_NEGATIVE_INTEGER");
  }
  if (!Number.isSafeInteger(state.logicalTime) || state.logicalTime < 0) {
    fail("LOGICAL_TIME_NON_NEGATIVE_INTEGER");
  }
  if (new Set(state.seatOrder).size !== state.seatOrder.length) {
    fail("SEAT_ORDER_UNIQUE");
  }
  for (const seatId of state.seatOrder) {
    if (!Object.hasOwn(state.seats, seatId) || !state.seats[seatId]) {
      fail("SEAT_ORDER_REFERENCE", { seatId });
    }
  }
  // Working diagnostic completing the explicit unique-zone obligation in §96.
  if (new Set(state.zoneOrder).size !== state.zoneOrder.length) {
    fail("ZONE_ORDER_UNIQUE");
  }
  const foundCards = new Set();
  for (const zoneId of state.zoneOrder) {
    if (!Object.hasOwn(state.zones, zoneId) || !state.zones[zoneId]) {
      fail("ZONE_ORDER_REFERENCE", { zoneId });
    }
    const zone = state.zones[zoneId];
    zone.cardIds.forEach((cardId, orderIndex) => {
      if (!Object.hasOwn(state.cards, cardId) || !state.cards[cardId]) {
        fail("ZONE_CARD_REFERENCE", { cardId });
      }
      const card = state.cards[cardId];
      if (foundCards.has(cardId)) {
        fail("CARD_IN_EXACTLY_ONE_ZONE", { cardId });
      }
      foundCards.add(cardId);
      if (card.zoneId !== zoneId || card.orderIndex !== orderIndex) {
        fail("CARD_ZONE_ORDER_AGREEMENT", { cardId });
      }
    });
  }
  if (foundCards.size !== Object.keys(state.cards).length) {
    fail("ALL_CARDS_IN_ZONE");
  }
}

return assertBaseInvariants;})();
const PHASE='HAND2_CHOICE',THIRD='HAND3_CHOICE';
const pending=s=>s.phase===PHASE||s.phase===THIRD;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const audience=({state,actor,binding})=>state.seatOrder.includes(actor?.seatId)&&binding?.seatId===actor.seatId;
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function fail(reason){throw new ProtocolError(ERROR.ACTION_NOT_LEGAL,{reason});}
function reindex(s,z){z.cardIds.forEach((id,i)=>{s.cards[id].zoneId=z.zoneId;s.cards[id].orderIndex=i;});}
/** Saves the actual first candidate and deals the actual second; later choices stay explicit. */
function createLaterOpeningRuleset(base){
 if(typeof base?.assertInvariants!=='function'||!base.actions?.DEAL_CANDIDATE_ONE)throw new TypeError('Existing sourced opening rules required');
 function asFirstChoice(s){
  assertBaseInvariants(s);const o=s.rules.opening,l=o.laterCandidate;
  inv(exact(l,['seatId','stage','savedFirstZoneId','savedFirstCardIds','secondCandidateCardIds',...(s.phase===THIRD?['thirdCandidateCardIds']:[])])&&l.stage===(s.phase===THIRD?3:2)&&s.seatOrder.includes(l.seatId)&&s.activeSeatId===l.seatId,'EXACT_LATER_CANDIDATE_RECORD');
  const z=o.zoneIdsBySeat[l.seatId],saved=s.zones[l.savedFirstZoneId],candidate=s.zones[z.candidate];
  inv(l.savedFirstZoneId===l.seatId+'-saved-first'&&saved?.zoneId===l.savedFirstZoneId&&saved.kind==='SAVED_CANDIDATE'&&saved.ownerSeatId===l.seatId,'OWN_SAVED_FIRST_ZONE');
  inv(saved.cardIds.length===5&&same(saved.cardIds,l.savedFirstCardIds)&&saved.cardIds.every(id=>s.cards[id].ownerSeatId===l.seatId),'EXACT_SAVED_FIRST_FIVE');
  inv(candidate.cardIds.length===5&&same(candidate.cardIds,l.stage===2?l.secondCandidateCardIds:l.thirdCandidateCardIds),'EXACT_CURRENT_CANDIDATE_FIVE');
  if(l.stage===3){const all=[...l.savedFirstCardIds,...l.secondCandidateCardIds,...l.thirdCandidateCardIds];inv(l.secondCandidateCardIds.length===5&&new Set(all).size===15&&all.every(id=>s.cards[id]?.ownerSeatId===l.seatId)&&same(s.zones[z.deck].cardIds.slice(-5),l.secondCandidateCardIds),'SECOND_RETURNED_BEFORE_THIRD');}
  inv(s.zoneOrder.length===9&&s.zoneOrder.at(-1)===saved.zoneId,'ONE_ADDITIONAL_SAVED_ZONE');
  // Validation projection only: both groups remain separate in actual state.
  const n=structuredClone(s),deck=n.zones[z.deck];deck.cardIds.push(...n.zones[l.savedFirstZoneId].cardIds);reindex(n,deck);
  delete n.zones[l.savedFirstZoneId];n.zoneOrder.pop();delete n.rules.opening.laterCandidate;n.phase='HAND1_CHOICE';base.assertInvariants(n);return n;
 }
 function validateHistory(s){
  const h=s.rules.opening.laterCandidateHistory;if(h===undefined)return;
  inv(Array.isArray(h)&&h.length>0&&h.length<=s.seatOrder.length,'EXPLICIT_ACCEPTED_CANDIDATE_HISTORY');const seats=new Set();
  for(const x of h){
   const second=x.acceptedCandidate===2;inv(exact(x,['seatId','acceptedCandidate','firstCandidateCardIds','acceptedCardIds',...(second?[]:['secondCandidateCardIds','thirdCandidateCardIds'])])&&s.seatOrder.includes(x.seatId)&&!seats.has(x.seatId)&&[1,2,3].includes(x.acceptedCandidate)&&s.rules.opening.acceptedBySeat[x.seatId]===true,'ONE_ACCEPTED_LATER_SEQUENCE_PER_SEAT');seats.add(x.seatId);
   const groups=second?[x.firstCandidateCardIds,x.acceptedCardIds]:[x.firstCandidateCardIds,x.secondCandidateCardIds,x.thirdCandidateCardIds];inv(groups.every(ids=>Array.isArray(ids)&&ids.length===5)&&Array.isArray(x.acceptedCardIds)&&x.acceptedCardIds.length===5,'HISTORICAL_CANDIDATE_FIVES');const ids=groups.flat();inv(new Set(ids).size===groups.length*5&&ids.every(id=>s.cards[id]?.ownerSeatId===x.seatId),'OWN_DISTINCT_HISTORICAL_CANDIDATES');
   if(!second)inv(same(x.acceptedCardIds,x.acceptedCandidate===1?x.firstCandidateCardIds:x.thirdCandidateCardIds),'ACTUAL_SELECTED_HISTORICAL_HAND');
  }
 }
 const assertInvariants=s=>{if(pending(s))asFirstChoice(s);else{inv(!Object.hasOwn(s.rules.opening,'laterCandidate'),'LATER_RECORD_ONLY_IN_LATER_PHASE');base.assertInvariants(s);}validateHistory(s);};
 const actions=Object.fromEntries(Object.entries(base.actions).map(([type,fn])=>[type,(s,a)=>{assertInvariants(s);if(pending(s))throw new ProtocolError('IMPLEMENTATION_UNAVAILABLE',{reason:'SECOND_CANDIDATE_CHOICE_UNIMPLEMENTED'});const r=fn(s,a);assertInvariants(r.state);return r;}]));
 actions.SAVE_FIRST_CONTINUE=(s,a)=>{
  assertInvariants(s);if(s.phase!=='HAND1_CHOICE')fail('FIRST_CANDIDATE_NOT_PENDING');if(a.seatId!==s.activeSeatId)fail('NOT_ACTIVE_OPENING_SEAT');if(!exact(a.payload,[]))fail('EMPTY_PAYLOAD_REQUIRED');
  const n=structuredClone(s),o=n.rules.opening,z=o.zoneIdsBySeat[a.seatId],deck=n.zones[z.deck],candidate=n.zones[z.candidate],zoneId=a.seatId+'-saved-first';
  inv(!Object.hasOwn(n.zones,zoneId)&&deck.cardIds.length>=5,'AVAILABLE_SAVED_ZONE_AND_NEXT_FIVE');
  const saved={zoneId,kind:'SAVED_CANDIDATE',ownerSeatId:a.seatId,cardIds:[...candidate.cardIds]};n.zones[zoneId]=saved;n.zoneOrder.push(zoneId);candidate.cardIds=deck.cardIds.splice(0,5);for(const zone of[saved,candidate,deck])reindex(n,zone);
  o.laterCandidate={seatId:a.seatId,stage:2,savedFirstZoneId:zoneId,savedFirstCardIds:[...saved.cardIds],secondCandidateCardIds:[...candidate.cardIds]};n.phase=PHASE;assertInvariants(n);
  return {state:n,events:[{type:'FIRST_CANDIDATE_SAVED_SECOND_DEALT',payload:{seatId:a.seatId,candidateNumber:2,savedCount:5,candidateCount:5}}]};
 };
 actions.ACCEPT_SECOND_NO_BONUS=(s,a)=>{
  assertInvariants(s);if(s.phase!==PHASE)fail('SECOND_CANDIDATE_NOT_PENDING');if(a.seatId!==s.activeSeatId)fail('NOT_ACTIVE_OPENING_SEAT');if(!exact(a.payload,[]))fail('EMPTY_PAYLOAD_REQUIRED');
  const l=s.rules.opening.laterCandidate,ready=asFirstChoice(s),r=base.actions.ACCEPT_FIRST_NO_BONUS(ready,a),n=r.state;
  n.rules.opening.laterCandidateHistory=[...(s.rules.opening.laterCandidateHistory??[]),{seatId:a.seatId,acceptedCandidate:2,firstCandidateCardIds:[...l.savedFirstCardIds],acceptedCardIds:[...l.secondCandidateCardIds]}];
  r.events=r.events.map(e=>e.type==='FIRST_HAND_ACCEPTED'?{type:'SECOND_HAND_ACCEPTED',payload:{...e.payload,acceptedCandidate:2,discardedFirstCount:5}}:e);assertInvariants(n);return r;
 };
 actions.DISCARD_SECOND_CONTINUE=(s,a)=>{
  assertInvariants(s);if(s.phase!==PHASE)fail('SECOND_CANDIDATE_NOT_PENDING');if(a.seatId!==s.activeSeatId)fail('NOT_ACTIVE_OPENING_SEAT');if(!exact(a.payload,[]))fail('EMPTY_PAYLOAD_REQUIRED');
  const n=structuredClone(s),o=n.rules.opening,l=o.laterCandidate,z=o.zoneIdsBySeat[a.seatId],deck=n.zones[z.deck],candidate=n.zones[z.candidate];deck.cardIds.push(...candidate.cardIds);candidate.cardIds=deck.cardIds.splice(0,5);reindex(n,deck);reindex(n,candidate);l.stage=3;l.thirdCandidateCardIds=[...candidate.cardIds];n.phase=THIRD;assertInvariants(n);
  return {state:n,events:[{type:'SECOND_CANDIDATE_RETURNED_THIRD_DEALT',payload:{seatId:a.seatId,candidateNumber:3,discardedCount:5,candidateCount:5}}]};
 };
 for(const type of ['ACCEPT_SAVED_FIRST','ACCEPT_THIRD_NO_BONUS'])actions[type]=(s,a)=>{
  assertInvariants(s);if(s.phase!==THIRD)fail('THIRD_CANDIDATE_NOT_PENDING');if(a.seatId!==s.activeSeatId)fail('NOT_ACTIVE_OPENING_SEAT');if(!exact(a.payload,[]))fail('EMPTY_PAYLOAD_REQUIRED');
  const l=s.rules.opening.laterCandidate,chooseFirst=type==='ACCEPT_SAVED_FIRST';let ready;
  if(chooseFirst){ready=structuredClone(s);const z=ready.rules.opening.zoneIdsBySeat[a.seatId],deck=ready.zones[z.deck],candidate=ready.zones[z.candidate];deck.cardIds.push(...candidate.cardIds);candidate.cardIds=[...l.savedFirstCardIds];delete ready.zones[l.savedFirstZoneId];ready.zoneOrder.pop();delete ready.rules.opening.laterCandidate;ready.phase='HAND1_CHOICE';reindex(ready,deck);reindex(ready,candidate);}else ready=asFirstChoice(s);
  const r=base.actions.ACCEPT_FIRST_NO_BONUS(ready,a),n=r.state,selected=chooseFirst?1:3;
  n.rules.opening.laterCandidateHistory=[...(s.rules.opening.laterCandidateHistory??[]),{seatId:a.seatId,acceptedCandidate:selected,firstCandidateCardIds:[...l.savedFirstCardIds],acceptedCardIds:[...(chooseFirst?l.savedFirstCardIds:l.thirdCandidateCardIds)],secondCandidateCardIds:[...l.secondCandidateCardIds],thirdCandidateCardIds:[...l.thirdCandidateCardIds]}];
  r.events=r.events.map(e=>e.type==='FIRST_HAND_ACCEPTED'?{type:'THIRD_STAGE_HAND_ACCEPTED',payload:{...e.payload,acceptedCandidate:selected,discardedUnusedCount:5}}:e);assertInvariants(n);return r;
 };
 function lists(args){assertInvariants(args.state);if(!audience(args))return {choices:[],unimplemented:[]};
  if(args.state.phase===THIRD){if(args.actor.seatId!==args.state.activeSeatId)return {choices:[],unimplemented:[]};return {choices:[['ACCEPT_SAVED_FIRST','Accept saved first candidate without bonus'],['ACCEPT_THIRD_NO_BONUS','Accept third candidate without bonus']].map(([type,label])=>({id:type,type,label,payload:{}})),unimplemented:[]};}
  if(args.state.phase===PHASE){if(args.actor.seatId!==args.state.activeSeatId)return {choices:[],unimplemented:[]};return {choices:[{id:'ACCEPT_SECOND_NO_BONUS',type:'ACCEPT_SECOND_NO_BONUS',label:'Accept second candidate without bonus',payload:{}},{id:'DISCARD_SECOND_CONTINUE',type:'DISCARD_SECOND_CONTINUE',label:'Discard second candidate and continue to third',payload:{}}],unimplemented:[['ACCEPT_SECOND_WITH_BONUS','Resolve second-candidate bonus options','SECOND_BONUS_UNIMPLEMENTED']].map(([type,label,reason])=>({id:type,type,label,payload:{},reason}))};}
  const choices=base.choicesForState(args),unimplemented=base.unimplementedForState(args),missing=unimplemented.find(x=>x.type==='SAVE_FIRST_CONTINUE');if(!missing)return {choices,unimplemented};
  const {reason,...choice}=missing;return {choices:[...choices,choice],unimplemented:unimplemented.filter(x=>x!==missing)};
 }
 const {bundleHash:oldCapture,...uncaptured}=base;
 return Object.freeze({...uncaptured,actions:Object.freeze(actions),assertInvariants,choicesForState:a=>lists(a).choices,unimplementedForState:a=>lists(a).unimplemented,
  publicViewForState:args=>{assertInvariants(args.state);const s=args.state;if(!pending(s))return base.publicViewForState(args);if(!audience(args))fail('ACTOR_AUDIENCE_REQUIRED');const o=s.rules.opening,l=o.laterCandidate,v=base.publicViewForState({...args,state:asFirstChoice(s)});
   const countsBySeat=Object.fromEntries(s.seatOrder.map(seat=>[seat,{...Object.fromEntries(['deck','hand','candidate','order'].map(k=>[k,s.zones[o.zoneIdsBySeat[seat][k]].cardIds.length])),savedFirst:seat===l.seatId?5:0}]));
   return {...v,phase:s.phase,countsBySeat,deckCountsBySeat:Object.fromEntries(s.seatOrder.map(seat=>[seat,countsBySeat[seat].deck])),activeCandidateNumber:l.stage,ownSavedFirstHand:args.actor.seatId===l.seatId?l.savedFirstCardIds.map(id=>publicOpeningCard(s.cards[id])):[]};}
 });
}

return createLaterOpeningRuleset(base);
})());
const assertFullCoreProfile=(()=>{
const ERROR = Object.freeze({
  INVALID_ENVELOPE: "INVALID_ENVELOPE",
  UNKNOWN_ACTION: "UNKNOWN_ACTION",
  ACTION_NOT_LEGAL: "ACTION_NOT_LEGAL",
  REVISION_MISMATCH: "REVISION_MISMATCH",
  DUPLICATE_ACTION: "DUPLICATE_ACTION",
  OPERATOR_EPOCH_STALE: "OPERATOR_EPOCH_STALE",
  HOST_LEASE_INVALID: "HOST_LEASE_INVALID",
  RULESET_UNAVAILABLE: "RULESET_UNAVAILABLE",
  RULE_PROFILE_MISMATCH: "RULE_PROFILE_MISMATCH",
  INVARIANT_FAILED: "INVARIANT_FAILED"
});

class ProtocolError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = "ProtocolError";
    this.code = code;
    this.details = details;
  }
}

// Core Rulebook v1.1 §6, native indexes 4771–5221; manual §150.1.
// This is the full numbered catalog, not a smaller replacement deck.
const entries = [
 ['Beginning as Unity',1],['Division',1],['Core',2],['Dirt',2],['Fool',0],
 ['Priest',1],['Wizard',6],['Demon Queen',3],['Evil Emperor',3],['Comfy Chair',1],
 ['Lovers',1],['Chariot',2],['Strength',3],['Hermit',6],['Wheel of Fortune',6],
 ['Justice',6],['Sacrifice',0],['Death',6],['Balance',5],['Warlord',4],
 ['Tower',3],['Star',2],['Moon',2],['Sun',4],['Judgment',2],['World',3],
 ['Knight',4],['Commander',4],['Ace',6]
];
const NUMBERED_MANIFEST = Object.freeze(entries.map(([name,rank],i)=>Object.freeze({
 number:i+1,name,rank,effect:i===14?'WHEEL_CONTINUATION':null
})));
function numberedDefinition(card){
 if(card?.kind!=='NUMBERED'||!Number.isInteger(card.number))return null;
 const definition=NUMBERED_MANIFEST[card.number-1];
 return definition&&card.rank===definition.rank?definition:null;
}

const FULL_CORE_PROFILE='SINGLE_CORE_PREPARED_SIX_VARIANT_EXAMPLE_V1';
const variants=['VANILLA','POWER','PINNACLE'];
function inv(ok,name){if(!ok)throw new ProtocolError(ERROR.INVARIANT_FAILED,{name});}
function unsupported(reason){throw new ProtocolError('IMPLEMENTATION_UNAVAILABLE',{reason});}
const title=s=>s[0]+s.slice(1).toLowerCase();
function publicOpeningCard(card){const d=numberedDefinition(card);return {cardId:card.matchCardId,kind:card.kind,name:d?.name??card.name,number:d?.number??null,rank:d?.rank??null,suit:card.suit,variant:card.kind==='NUMBERED'?null:card.variant};}
function coreCards(seatId,suit){
 const raw=NUMBERED_MANIFEST.map(d=>({matchCardId:`${seatId}-n${d.number}`,kind:'NUMBERED',number:d.number,rank:d.rank,name:d.name,suit}));
 raw.push({matchCardId:`${seatId}-game-on`,kind:'GAME_ON',name:'Game On!!',variant:null,suit});
 for(const variant of variants)raw.push({matchCardId:`${seatId}-fusion-${variant.toLowerCase()}`,kind:'FUSION_LORD',name:`${title(variant)} Fusion Lord`,variant,suit});
 for(let i=1;i<=4;i++)raw.push({matchCardId:`${seatId}-seer-${i}`,kind:'SEER',name:'Seer',variant:null,suit});
 for(const kind of ['SPY','THIEF'])for(const variant of variants)raw.push({matchCardId:`${seatId}-${kind.toLowerCase()}-${variant.toLowerCase()}`,kind,name:`${title(variant)} ${title(kind)}`,variant,suit});
 return raw.map(card=>({...card,ownerSeatId:seatId}));
}
/** Validates one supported prepared example profile, not all legal game decks. */
function assertFullCoreProfile(s){
 const p=s.rules.opening.profile;if(p?.id!==FULL_CORE_PROFILE)unsupported('OPENING_PROFILE_UNIMPLEMENTED');
 inv(s.seatOrder.length===2,'TWO_PLAYER_OPENING_ONLY');inv(Object.keys(s.cards).length===86,'TWO_COMPLETE_43_CARD_CORES');
 for(const seat of s.seatOrder){
  const settings=p.seats?.[seat];inv(settings&&settings.agreed===true,'EXPLICIT_AGREED_DECK_AND_HAND');
  if(settings.preparation!=='AGREED_PREPARED'||settings.coreCount!==1||settings.baseHandSize!==5||settings.normalHandLimit!==7)unsupported('OPENING_CONFIGURATION_UNIMPLEMENTED');
  inv(typeof settings.primarySuit==='string'&&settings.primarySuit.length>0,'EXPLICIT_PRIMARY_SUIT');
  const owned=Object.values(s.cards).filter(card=>card.ownerSeatId===seat);inv(owned.length===43,'OWNED_COMPLETE_CORE');
  const numbered=owned.filter(card=>card.kind==='NUMBERED');inv(numbered.length===29,'FULL_29_NUMBERED_MANIFEST');
  inv(new Set(numbered.map(card=>card.number)).size===29&&numbered.every(card=>numberedDefinition(card)),'EXACT_NUMBER_RANK_MANIFEST');
  inv(numbered.every(card=>card.suit===settings.primarySuit),'NUMBERED_MAIN_SUIT');
  const byKind=kind=>owned.filter(card=>card.kind===kind);
  inv(byKind('GAME_ON').length===1&&byKind('FUSION_LORD').length===3&&byKind('SEER').length===4&&byKind('SPY').length+byKind('THIEF').length===6,'FULL_SPECIAL_ALLOTMENT');
  inv(byKind('GAME_ON').concat(byKind('FUSION_LORD')).every(card=>card.suit===settings.primarySuit),'CORE_SPECIAL_MAIN_SUIT');
  for(const kind of ['FUSION_LORD','SPY','THIEF'])if(byKind(kind).length!==3||variants.some(v=>byKind(kind).filter(card=>card.variant===v).length!==1))unsupported('SPECIAL_VARIANT_EXAMPLE_PROFILE_UNIMPLEMENTED');
  if(byKind('SEER').concat(byKind('SPY'),byKind('THIEF')).some(card=>card.suit!==settings.primarySuit))unsupported('CUSTOM_SPECIAL_SUIT_PROFILE_UNIMPLEMENTED');
  for(const kind of ['FUSION_LORD','SPY','THIEF'])inv(byKind(kind).every(card=>card.name===`${title(card.variant)} ${kind==='FUSION_LORD'?'Fusion Lord':title(kind)}`),'SPECIAL_NAME_VARIANT_IDENTITY');
  inv(byKind('SEER').every(card=>card.name==='Seer')&&byKind('GAME_ON').every(card=>card.name==='Game On!!'),'SPECIAL_NAME_IDENTITY');
  inv(byKind('SEER').concat(byKind('GAME_ON')).every(card=>card.variant===null),'NONVARIANT_SPECIAL_IDENTITY');
  inv(owned.every(card=>typeof card.name==='string'&&typeof card.suit==='string'&&card.matchCardId&&Object.hasOwn(s.cards,card.matchCardId)&&s.cards[card.matchCardId]===card),'CARD_PUBLIC_IDENTITY');
 }
}

return assertFullCoreProfile;
})();

/** Public facts only. One suit follows from this validated single-core profile,
 * not a general rule equating core count, suit count or current hand count. */
function publicOpeningProfileBySeat(state) {
  assertFullCoreProfile(state);
  return Object.fromEntries(state.seatOrder.map(seatId => {
    const settings = state.rules.opening.profile.seats[seatId];
    return [seatId, {
      primarySuit: settings.primarySuit,
      suitCount: 1,
      baseHandSize: settings.baseHandSize
    }];
  }));
}

/** Extends only the existing authorized view; gameplay and choices are retained. */
function createPublicOpeningProfileRuleset(base) {
  if (typeof base?.publicViewForState !== 'function' || typeof base?.assertInvariants !== 'function') {
    throw new TypeError('Existing sourced opening rules required');
  }
  const {bundleHash: priorCaptureIdentity, ...uncaptured} = base;
  return Object.freeze({...uncaptured, publicViewForState: args => {
    const {state, actor, binding} = args;
    if (!state.seatOrder.includes(actor?.seatId) || binding?.seatId !== actor.seatId) {
      throw new Error('Actor audience required');
    }
    const view = base.publicViewForState(args);
    return {...view, openingProfileBySeat: publicOpeningProfileBySeat(state)};
  }});
}

function createEstablishedLockedHandRuleset(base) {
 const clone=x=>structuredClone(x), own=(x,k)=>x!=null&&Object.hasOwn(x,k);
 const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
 const stable=x=>JSON.stringify(sort(x));
 function sort(x){return Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x;}
 function error(reason,invariant=false){const e=new Error(reason);e.code=invariant?'INVARIANT_FAILED':reason.endsWith('_UNIMPLEMENTED')?'IMPLEMENTATION_UNAVAILABLE':'ACTION_NOT_LEGAL';e.details=invariant?{name:reason}:{reason};throw e;}
 const inv=(ok,name)=>{if(!ok)error(name,true);};
 const h=s=>s.rules.establishedLocked,c=s=>s.rules.continuation,q=s=>s.rules.check;
 const old=s=>s.rules.setupBridge.emptyCentral?.lockedHandGrowth;
 const hand=(s,seat=s.activeSeatId)=>s.zones[s.rules.handZoneIdsBySeat[seat]].cardIds;
 const ordinary=card=>card?.kind==='NUMBERED'&&card.number!==15;
 const semantic=s=>({phase:s.phase,lifecycle:s.lifecycle,result:s.result,activeSeatId:s.activeSeatId,seatOrder:s.seatOrder,seats:s.seats,deadlines:s.deadlines,cards:s.cards,zones:s.zones,zoneOrder:s.zoneOrder,rules:s.rules});
 const verified=new Set();
 function remember(s){verified.add(stable(semantic(s)));if(verified.size>24)verified.delete(verified.values().next().value);}
 function legacyCap(s,seat){return 7+(old(s)?.burns??[]).filter(b=>b.seatId===seat&&b.dueOwnTurn<=q(s).ownTurnsBySeat[seat]).reduce((n,b)=>n+b.originalIncrement,0);}
 function derived(s){
  const effective={},increments={},pending={};
  for(const seat of s.seatOrder){
   const burns=h(s).burns.filter(b=>b.seatId===seat),waiting=burns.filter(b=>b.dueOwnTurn>q(s).ownTurnsBySeat[seat]);
   inv(waiting.length<=1,'ESTABLISHED_ONE_PENDING_INCREASE');
   effective[seat]=legacyCap(s,seat)+burns.filter(b=>b.dueOwnTurn<=q(s).ownTurnsBySeat[seat]).length*7;
   increments[seat]=old(s)?.originalIncrementsBySeat[seat]??(burns.length?7:null);
   pending[seat]=waiting.length?{dueOwnTurn:waiting[0].dueOwnTurn,increment:7}:clone(old(s)?.pendingBySeat[seat]??null);
   inv(Number.isSafeInteger(effective[seat]),'ESTABLISHED_SAFE_CAP');
  }
  return {effectiveHandLimitsBySeat:effective,originalIncrementsBySeat:increments,pendingBySeat:pending};
 }
 function refresh(s){const before={...c(s).effectiveHandLimitsBySeat},next=derived(s);Object.assign(h(s),next);c(s).effectiveHandLimitsBySeat={...next.effectiveHandLimitsBySeat};return s.seatOrder.filter(seat=>before[seat]!==next.effectiveHandLimitsBySeat[seat]).map(seatId=>({type:'LOCKED_HAND_CAP_INCREASED',payload:{seatId,previousCap:before[seatId],effectiveCap:next.effectiveHandLimitsBySeat[seatId],ownTurn:q(s).ownTurnsBySeat[seatId]}}));}
 function captureTurn(s){return {seatId:s.activeSeatId,ownTurn:q(s).ownTurnsBySeat[s.activeSeatId],turnNumber:c(s).turnNumber,handCardIds:[...hand(s)],cap:c(s).effectiveHandLimitsBySeat[s.activeSeatId],stage:'CHOICE'};}
 function initialize(s){
  inv(!own(s.rules,'establishedLocked'),'ESTABLISHED_HISTORY_NOT_REPLACED');
  const root=clone(s);s.rules.establishedLocked={version:1,root,commands:[],turnStart:null,burns:[],effectiveHandLimitsBySeat:{},originalIncrementsBySeat:{},pendingBySeat:{}};
  refresh(s);if(s.phase==='TURN_START')h(s).turnStart=captureTurn(s);
 }
 function cleanReason(s){
  const r=s.rules,x=q(s),z=c(s),setup=r.setupBridge;
  if(!exact(s,['schemaVersion','protocolId','protocolVersion','matchId','pileInstanceId','ruleset','revision','logicalTime','lifecycle','phase','activeSeatId','seatOrder','seats','zoneOrder','zones','cards','rules','deadlines','result','previousStateHash','lastActionId'])||!exact(s.deadlines,[])||
   !exact(r,['opening','setupBridge','normalActionRemaining','handZoneIdsBySeat','eligiblePileIdsBySeat','piles','scope','continuation','check','establishedLocked'])||
   !exact(z,['deckZoneIdsBySeat','pendingDrawZoneId','effectiveHandLimitsBySeat','bonusDrawRemaining','pendingDraw','obligations','tokens','turnNumber'])||
   !exact(x,['gameId','gameWinTarget','ownTurnsBySeat','gameWinsBySeat','gameLossesBySeat','intentsBySeat','firstGameplayActionTaken','controlledCardIds','effectResponseClear','gameResult','matchWinnerSeatId'])||
   !exact(setup,['gameId','gameWinTarget','interpretation','seedCardIdsBySeat','personalPileIdsBySeat','centralPileId','firstCentralCardId','firstCentralSeatId',...(own(setup,'firstCentralPasses')?['firstCentralPasses']:[]),...(own(setup,'emptyCentral')?['emptyCentral']:[])]))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  if(z.obligations.length||z.tokens.length||x.controlledCardIds.length||!x.effectResponseClear||z.pendingDraw||z.bonusDrawRemaining||s.zones[z.pendingDrawZoneId].cardIds.length||r.normalActionRemaining!==1)return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  if(!exact(s.seats,s.seatOrder)||s.seatOrder.some(seat=>!exact(s.seats[seat],['seatId'])))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  const opening=r.opening;
  if(!exact(opening,['profile','zoneIdsBySeat','revealsBySeat','acceptedBySeat','turnOrder',...['firstHandBonusTakenBySeat','orderTieHistory','laterCandidateHistory'].filter(key=>own(opening,key))])||!exact(opening.zoneIdsBySeat,s.seatOrder)||!exact(opening.revealsBySeat,s.seatOrder)||!exact(opening.acceptedBySeat,s.seatOrder)||s.seatOrder.some(seat=>!exact(opening.zoneIdsBySeat[seat],['deck','hand','candidate','order'])))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  const profile=opening.profile;
  if(!exact(profile,['id','seats',...(own(profile,'internalNotes')?['internalNotes']:[])])||!exact(profile.seats,s.seatOrder)||s.seatOrder.some(seat=>!exact(profile.seats[seat],['agreed','preparation','primarySuit','coreCount','baseHandSize','normalHandLimit',...['roster','acknowledgment','suitCount'].filter(key=>own(profile.seats[seat],key))])))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  if(Object.values(x.intentsBySeat).some(intent=>intent&&!exact(intent,['gameId','seatId','declaredOwnTurn','intendedCardId','status',...(own(intent,'reason')?['reason']:[])])))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  for(const map of [setup.seedCardIdsBySeat,setup.personalPileIdsBySeat,r.handZoneIdsBySeat,r.eligiblePileIdsBySeat,z.deckZoneIdsBySeat,z.effectiveHandLimitsBySeat,x.ownTurnsBySeat,x.gameWinsBySeat,x.gameLossesBySeat,x.intentsBySeat])if(!exact(map,s.seatOrder))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  const ids=['central',...s.seatOrder.map(seat=>setup.personalPileIdsBySeat[seat])];
  if(!exact(r.piles,ids)||s.seatOrder.some(seat=>!exact(r.eligiblePileIdsBySeat,s.seatOrder)||stable([...r.eligiblePileIdsBySeat[seat]].sort())!==stable([...ids].sort())))return 'ESTABLISHED_TARGET_INVENTORY_UNIMPLEMENTED';
  if(Object.values(r.piles).some(p=>!exact(p,['zoneId','kind','ownerSeatId','leadCardId','leadSeatId','access'])||p.access!=='OPEN'||!ordinary(s.cards[p.leadCardId])))return 'ESTABLISHED_LEAD_CONTEXT_UNIMPLEMENTED';
  if(Object.values(s.zones).some(zone=>!exact(zone,['zoneId','kind','ownerSeatId','cardIds'])))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  if(Object.values(s.cards).some(card=>!exact(card,card.kind==='NUMBERED'?['matchCardId','kind','number','rank','name','suit','ownerSeatId','zoneId','orderIndex']:['matchCardId','kind','name','variant','suit','ownerSeatId','zoneId','orderIndex'])))return 'ESTABLISHED_RESOURCE_CONTEXT_UNIMPLEMENTED';
  if(s.seatOrder.some(seat=>s.zones[z.deckZoneIdsBySeat[seat]].cardIds.length===0))return 'ESTABLISHED_EXHAUSTION_CONTEXT_UNIMPLEMENTED';
  if(!hand(s).every(id=>ordinary(s.cards[id])))return 'ESTABLISHED_ACTION_COVERAGE_UNIMPLEMENTED';
  if(hand(s).some(id=>ids.some(pileId=>{const a=s.cards[id],b=s.cards[r.piles[pileId].leadCardId];return Math.abs(a.number-b.number)<=1||a.rank===b.rank;})))return 'ESTABLISHED_HELD_PLAY_AVAILABLE';
  return null;
 }
 function endReason(s){
  if(s.phase!=='NORMAL_ACTION')return 'ESTABLISHED_NO_ACTION_END_UNAVAILABLE';
  const t=h(s)?.turnStart;if(!t||t.seatId!==s.activeSeatId||t.ownTurn!==q(s).ownTurnsBySeat[s.activeSeatId]||t.turnNumber!==c(s).turnNumber)return 'ESTABLISHED_TURN_START_PROVENANCE_REQUIRED';
  const reason=cleanReason(s);if(reason)return reason;
  if(t.cap!==c(s).effectiveHandLimitsBySeat[s.activeSeatId])return 'ESTABLISHED_TURN_CAP_CHANGED';
  if(t.stage==='SKIPPED'&&!q(s).firstGameplayActionTaken&&t.handCardIds.length===t.cap&&stable(t.handCardIds)===stable(hand(s)))return null;
  if(t.stage==='KEPT'&&t.handCardIds.length<t.cap&&hand(s).length===t.handCardIds.length+1&&t.handCardIds.every((id,index)=>hand(s)[index]===id))return null;
  return 'ESTABLISHED_NO_ACTION_END_UNAVAILABLE';
 }
 function seerToken(s){return c(s)?.tokens.find(t=>t.kind==='SEER_OPTIONAL_ACTIVATION');}
 function seerReason(s,seat,payload){
  if(seat!==s.activeSeatId)return 'NOT_ACTIVE_PLAYER';
  if(s.phase!=='NORMAL_ACTION'||s.rules.normalActionRemaining!==1)return 'NORMAL_ACTION_UNAVAILABLE';
  if(!exact(payload,['cardId','pileId'])||typeof payload.cardId!=='string'||typeof payload.pileId!=='string')return 'EXACT_CARD_AND_PILE_REQUIRED';
  const card=s.cards[payload.cardId],pile=s.rules.piles[payload.pileId];
  if(!card||card.ownerSeatId!==seat||!hand(s,seat).includes(payload.cardId))return 'CARD_NOT_IN_OWN_HAND';
  if(card.kind!=='SEER')return 'SEER_CARD_REQUIRED';
  if(!pile||!s.rules.eligiblePileIdsBySeat[seat].includes(payload.pileId))return 'PILE_NOT_ELIGIBLE';
  if(pile.access!=='OPEN')return 'PILE_BLOCKED';
  if(!h(s)||q(s).ownTurnsBySeat[seat]<=1||hand(s).length<=1||Object.values(q(s).intentsBySeat).some(Boolean))return 'SEER_CHECK_OR_INITIAL_CONTEXT_UNIMPLEMENTED';
  if(hand(s).some(id=>id!==payload.cardId&&!ordinary(s.cards[id])))return 'SEER_OTHER_RESOURCE_CONTEXT_UNIMPLEMENTED';
  const reason=cleanReason(s);
  if(reason!=='ESTABLISHED_ACTION_COVERAGE_UNIMPLEMENTED')return reason??'SEER_CONTEXT_UNIMPLEMENTED';
  return null;
 }
 function seerAction(s,a){
  if(a.type==='PLAY_SEER'){
   const reason=seerReason(s,a.seatId,a.payload);if(reason)error(reason);
   const n=clone(s),{cardId,pileId}=a.payload,pile=n.rules.piles[pileId],from=n.zones[n.cards[cardId].zoneId],to=n.zones[pile.zoneId],priorLeadCardId=pile.leadCardId;
   from.cardIds.splice(from.cardIds.indexOf(cardId),1);to.cardIds.push(cardId);
   for(const zone of [from,to])zone.cardIds.forEach((id,orderIndex)=>Object.assign(n.cards[id],{zoneId:zone.zoneId,orderIndex}));
   pile.leadCardId=cardId;pile.leadSeatId=a.seatId;n.rules.normalActionRemaining=0;n.phase='BONUS_DRAW_CHOICE';c(n).bonusDrawRemaining=1;q(n).firstGameplayActionTaken=true;
   const token={id:'seer:'+cardId+':'+c(n).turnNumber,kind:'SEER_OPTIONAL_ACTIVATION',cardId,pileId,seatId:a.seatId,turnNumber:c(n).turnNumber,optional:true,expires:'EXPLICIT_OWN_TURN_END'};
   c(n).tokens.push(token);
   return {state:n,events:[{type:'SEER_PLACED',payload:{cardId,pileId,seatId:a.seatId,priorLeadCardId}},{type:'SEER_ACTIVATION_GRANTED',payload:clone(token)},{type:'BONUS_DRAW_EARNED',payload:{seatId:a.seatId,count:1,optional:true}}]};
  }
  if(a.seatId!==s.activeSeatId)error('NOT_ACTIVE_PLAYER');
  const token=seerToken(s);
  if(!token)error('NO_SEER_ACTIVATION_AVAILABLE');
  if(!exact(a.payload,['tokenId'])||a.payload.tokenId!==token.id)error('EXACT_SEER_TOKEN_REQUIRED');
  const n=clone(s);c(n).tokens=c(n).tokens.filter(t=>t.id!==token.id);
  return {state:n,events:[{type:'SEER_ACTIVATION_DECLINED',payload:{seatId:a.seatId,tokenId:token.id,cardId:token.cardId,waived:1}}]};
 }
 const actionTypes=[...Object.keys(base.actions),'PLAY_SEER','DECLINE_SEER_ACTIVATION'];
 function dispatch(s,a){
  if(['PLAY_SEER','DECLINE_SEER_ACTIVATION'].includes(a.type))return seerAction(s,a);
  if(seerToken(s)&&a.type!=='DECLINE_BONUS')error('SEER_BANKED_CONTINUATION_UNIMPLEMENTED');
  return base.actions[a.type](s,a);
 }
 function seerLists(args,choices,unimplemented){
  const s=args.state;if(!c(s)||args.actor?.seatId!==s.activeSeatId||args.binding?.seatId!==s.activeSeatId)return;
  const entry=(type,payload,label)=>({id:JSON.stringify([type,payload]),type,payload,label});
  const token=seerToken(s);
  if(token){
   for(const choice of choices.splice(0)){if(choice.type==='DECLINE_BONUS')choices.push(choice);else unimplemented.push({...choice,reason:'SEER_BANKED_CONTINUATION_UNIMPLEMENTED'});}
   choices.push(entry('DECLINE_SEER_ACTIVATION',{tokenId:token.id},'Voluntarily decline the optional Seer activation'));
   unimplemented.push({...entry('USE_SEER_ACTIVATION',{tokenId:token.id},'Use the optional Special activation'),reason:'SEER_ACTIVATION_EFFECTS_UNIMPLEMENTED'});
   return;
  }
  if(s.phase==='NORMAL_ACTION')for(const cardId of hand(s))if(s.cards[cardId].kind==='SEER')for(const pileId of s.rules.eligiblePileIdsBySeat[s.activeSeatId]){
   const payload={cardId,pileId},reason=seerReason(s,s.activeSeatId,payload),choice=entry('PLAY_SEER',payload,'Play Seer on '+pileId+' and receive an optional activation');
   if(!reason)choices.push(choice);else if(reason.endsWith('_UNIMPLEMENTED'))unimplemented.push({...choice,reason});
  }
 }

 function core(s,a){
  let input=s,burn=null;
  if(a.type==='END_TURN'&&s.phase==='NORMAL_ACTION'){
   if(a.seatId!==s.activeSeatId)error('NOT_ACTIVE_PLAYER');if(!exact(a.payload,[]))error('EMPTY_PAYLOAD_REQUIRED');
   const reason=endReason(s);if(reason)error(reason);
   input=clone(s);const t=h(input).turnStart;
   if(t.stage==='SKIPPED'){
    burn={seatId:a.seatId,ownTurn:t.ownTurn,capBefore:t.cap,originalIncrement:7,dueOwnTurn:t.ownTurn+1,handCardIds:[...hand(input)],pileLeads:Object.fromEntries(Object.entries(input.rules.piles).map(([id,p])=>[id,p.leadCardId]))};
    h(input).burns.push(burn);
   }
   input.phase='END_READY';input.rules.normalActionRemaining=0;
  }
  const r=dispatch(input,a),n=r.state;
  if(!c(n))return r;
  if(!h(n)){initialize(n);return r;}
  const priorCaps={...c(s).effectiveHandLimitsBySeat};
  refresh(n);
  r.events=r.events.filter(e=>e.type!=='LOCKED_HAND_CAP_INCREASED');
  for(const seatId of n.seatOrder)if(priorCaps[seatId]!==c(n).effectiveHandLimitsBySeat[seatId])r.events.push({type:'LOCKED_HAND_CAP_INCREASED',payload:{seatId,previousCap:priorCaps[seatId],effectiveCap:c(n).effectiveHandLimitsBySeat[seatId],ownTurn:q(n).ownTurnsBySeat[seatId]}});
  if(a.type==='END_TURN'){
   h(n).turnStart=captureTurn(n);
   if(input!==s){r.events=r.events.filter(e=>e.type!=='TURN_ENDED');r.events.push({type:'ESTABLISHED_NO_ACTION_TURN_ENDED',payload:{seatId:a.seatId,nextSeatId:n.activeSeatId,bonusDrawEarned:false}});}
   if(burn)r.events.push({type:'LOCKED_HAND_BURNED',payload:{seatId:a.seatId,effectiveCap:burn.capBefore,increment:7,dueOwnTurn:burn.dueOwnTurn,bonusDrawEarned:false}});
  }else if(h(n).turnStart){
   if(a.type==='SKIP_BEGINNING')h(n).turnStart.stage='SKIPPED';
   else if(a.type==='DRAW_BEGINNING')h(n).turnStart.stage='VIEWED';
   else if(s.phase==='DRAW_PENDING'&&c(s).pendingDraw?.stage==='BEGINNING'&&['KEEP_DRAWN','RETURN_DRAWN'].includes(a.type))h(n).turnStart.stage=a.type==='KEEP_DRAWN'?'KEPT':'RETURNED';
   else if(!['DECLARE_CHECK'].includes(a.type))h(n).turnStart.stage='ACTED';
  }
  h(n).commands.push({seatId:a.seatId,type:a.type,payload:clone(a.payload)});
  return r;
 }
 function assertState(s){
  base.assertInvariants(s);const record=h(s);
  if(!record){if(c(s))for(const seat of s.seatOrder)inv(c(s).effectiveHandLimitsBySeat[seat]===legacyCap(s,seat),'NO_UNRECORDED_ESTABLISHED_CAP');return;}
  inv(c(s)&&exact(record,['version','root','commands','turnStart','burns','effectiveHandLimitsBySeat','originalIncrementsBySeat','pendingBySeat'])&&record.version===1&&Array.isArray(record.commands)&&Array.isArray(record.burns),'EXACT_ESTABLISHED_HISTORY');
  if(verified.has(stable(semantic(s))))return;
  const root=clone(record.root);inv(root?.rules&&!own(root.rules,'establishedLocked')&&root.rules.continuation,'ESTABLISHED_REPLAY_ROOT');
  root.ruleset=clone(s.ruleset);base.assertInvariants(root);
  for(const seat of root.seatOrder)inv(c(root).effectiveHandLimitsBySeat[seat]===legacyCap(root,seat),'ESTABLISHED_ROOT_HAS_NO_NEW_CAP');
  let replay=root;initialize(replay);
  h(replay).root=clone(record.root);
  for(const command of record.commands){inv(exact(command,['seatId','type','payload'])&&typeof command.type==='string'&&actionTypes.includes(command.type),'EXACT_ESTABLISHED_ACCEPTED_COMMAND');replay=core(replay,command).state;}
  inv(stable(semantic(replay))===stable(semantic(s)),'ESTABLISHED_ACCEPTED_COMMAND_REPLAY');remember(s);
 }
 function run(type,s,a){assertState(s);let input=s;if(c(s)&&!h(s)){input=clone(s);initialize(input);}const r=core(input,{...a,type});base.assertInvariants(r.state);if(h(r.state))remember(r.state);return r;}
 function lists(args){
  const s=args.state;assertState(s);const choices=base.choicesForState(args),unimplemented=base.unimplementedForState(args);
  if(c(s)&&h(s)&&s.phase==='NORMAL_ACTION'&&args.actor?.seatId===s.activeSeatId&&args.binding?.seatId===s.activeSeatId){
   const reason=endReason(s),entry={id:JSON.stringify(['END_TURN',{}]),type:'END_TURN',payload:{},label:h(s).turnStart?.stage==='SKIPPED'?'Burn this locked turn for a hand-limit increase on your next turn':'Explicitly end this no-action turn'};
   if(reason===null)choices.push(entry);else if(reason.endsWith('_UNIMPLEMENTED'))unimplemented.push({...entry,reason});
  }
  seerLists(args,choices,unimplemented);
  return {choices,unimplemented};
 }
 return Object.freeze({...base,actions:Object.freeze(Object.fromEntries(actionTypes.map(type=>[type,(s,a)=>run(type,s,a)]))),assertInvariants:assertState,choicesForState:args=>lists(args).choices,unimplementedForState:args=>lists(args).unimplemented,publicViewForState:args=>{assertState(args.state);const s=args.state,v=base.publicViewForState(args);return !h(s)?v:{...v,seerActivationOptions:(c(s)?.tokens??[]).filter(t=>t.kind==='SEER_OPTIONAL_ACTIVATION').map(t=>({...clone(t),useImplemented:false,declineImplemented:true})),effectiveHandLimitsBySeat:{...h(s).effectiveHandLimitsBySeat},originalHandLimitIncrementsBySeat:{...h(s).originalIncrementsBySeat},pendingHandLimitGrowthBySeat:clone(h(s).pendingBySeat),ownTurnsBySeat:{...q(s).ownTurnsBySeat}};}});
}

return createPublicOpeningProfileRuleset(createEstablishedLockedHandRuleset(base));
})();
