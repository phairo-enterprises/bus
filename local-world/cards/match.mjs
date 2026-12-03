import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import baseRules from './rules/base.mjs';
import bonusRules from './rules/bonus.mjs';
import cleanupRules from './rules/cleanup.mjs';
import tourRules from './rules/tour.mjs';
import {registerRuleset,getRuleset} from './referee/rules/registry.js';
import {reduce} from './referee/rules/reduce.js';
import {assertBaseInvariants} from './referee/rules/assert-invariants.js';
import {hashValue} from './referee/state/hash-state.js';
import {deepFreeze} from './referee/state/freeze.js';

const genesis=JSON.parse(readFileSync(new URL('./rules/genesis.json',import.meta.url)));
const tour=JSON.parse(readFileSync(new URL('./rules/tour-opening.json',import.meta.url)));
const releases=[
  ['base',baseRules,'ad54a13c36c66e43d631112f3001e0ef665cfc452f53dce81bc76a01716c34fa'],
  ['bonus',bonusRules,'21ee9a6735200f824b0d30091a4a05d18b7d190835e053e38e2c6a228b3ce151'],
  ['cleanup',cleanupRules,'e366b008013e6c6088a21df352417187adb33a94cbdf5c87d28486d1b48e9926'],
  ['tour',tourRules,'cecc8ff3381120eade9eaf18c1269f4648a87c68244ac744fd98b4a31154d828']
];
for(const [file,rule,expected] of releases){
  const bytes=readFileSync(new URL('./rules/'+file+'.mjs',import.meta.url));
  if(createHash('sha256').update(bytes).digest('hex')!==expected)throw Error('Card rules failed integrity check: '+file);
  registerRuleset(deepFreeze({...rule,bundleHash:'sha256:'+expected}));
}

export const fail=(status,message)=>Object.assign(Error(message),{status});

function initialState(matchId){
  const state=structuredClone(genesis);
  state.matchId=matchId;
  state.rules.setupBridge.gameId=matchId+'-game';
  state.ruleset=ruleIdentity(baseRules);
  return state;
}
function ruleIdentity(rule){
  const {id,version,bundleHash}=getRuleset(rule.id,rule.version);
  return {id,version,bundleHash};
}
function audience(state,seat){
  const {protocolId,protocolVersion,matchId}=state;
  const actor={protocolId,protocolVersion,matchId,rulesetId:state.ruleset.id,rulesetVersion:state.ruleset.version,
    accountId:'fixture-account-'+seat,characterId:'fixture-character-'+seat,seatId:seat,
    operatorId:'fixture-local-operator',executionHostId:'fixture-local-host'};
  return {state,actor,binding:{seatId:seat}};
}
// Use the original boundary shape. Historical private journals carry their
// original activation evidence; new journals record the same pinned rules.
function activate(state,rule,extensionId,evidence){
  const oldRuleset=state.ruleset,newRuleset=ruleIdentity(rule);
  const matchId=state.matchId,revision=state.revision+1,previousStateHash=hashValue(state);
  const next={...state,ruleset:newRuleset,revision,previousStateHash};
  if(Object.hasOwn(state,'rulesetVersion'))next.rulesetVersion=rule.version;
  assertBaseInvariants(next);rule.assertInvariants(next);
  const fields={extensionId,matchId,revision,oldRuleset,newRuleset,evidence};
  return {next,entry:{kind:'extension',receipt:{...fields,previousStateHash,nextStateHash:hashValue(next)},
    event:{...fields,type:'IMPLEMENTATION_ACTIVATED'}}};
}
function nextRule(state){
  if(state.ruleset.version===baseRules.version && state.phase==='HAND1_CHOICE')
    return [bonusRules,'http-full-bonus'];
  if(state.ruleset.version===bonusRules.version && state.phase==='END_READY'){
    const player=state.activeSeatId;
    if(!bonusRules.unimplementedForState(audience(state,player)).some(x=>x.reason==='EXCESS_FUSION_CLEANUP_UNIMPLEMENTED'))return null;
    const upgraded={...state,ruleset:ruleIdentity(cleanupRules)};
    if(Object.hasOwn(upgraded,'rulesetVersion'))upgraded.rulesetVersion=cleanupRules.version;
    if(cleanupRules.choicesForState(audience(upgraded,player)).some(x=>x.type==='RETURN_EXCESS_FUSION'))
      return [cleanupRules,'http-full-cleanup'];
  }
  return null;
}
function replay(matchId,entries,tourEdition){
  let state=tourEdition?structuredClone(tour.initial):initialState(matchId);
  for(const saved of entries){
    if(saved.kind==='action'){
      const result=reduce(state,saved.action,saved.context);
      if(hashValue(result)!==hashValue(saved.result))throw Error('Card journal action mismatch');
      state=result.nextState;
    }else if(saved.kind==='extension'){
      const upgrade=nextRule(state);
      if(!upgrade || upgrade[1]!==saved.receipt.extensionId)throw Error('Unexpected card rules upgrade');
      const {next,entry}=activate(state,...upgrade,saved.receipt.evidence);
      if(hashValue(entry)!==hashValue(saved))throw Error('Card journal upgrade mismatch');
      state=next;
    }else throw Error('Unknown card journal entry');
  }
  return state;
}
export function openMatch(matchId,entries,tourEdition=false){
  const journal=entries.slice();
  let state=replay(matchId,journal,tourEdition);
  function show(seat){
    const rules=getRuleset(state.ruleset.id,state.ruleset.version),args=audience(state,seat);
    return {seat,matchId,revision:state.revision,rulesVersion:rules.version,
      view:rules.publicViewForState(args),choices:rules.choicesForState(args).map(({id,label,type,payload})=>({id,label,type,payload})),
      unavailable:rules.unimplementedForState(args).map(row=>row.label)};
  }
  function choose(seat,input){
    if(input.revision!==state.revision)throw fail(409,'The table changed. Refresh your choices.');
    const offered=show(seat).choices.find(choice=>choice.id===input.choiceId);
    if(!offered)throw fail(409,'That choice is unavailable to this seat.');
    const action={...audience(state,seat).actor,type:offered.type,payload:offered.payload,actionId:input.requestId,
      logicalTime:state.logicalTime+1,expectedRevision:state.revision};
    const context={refereeProfile:tourEdition?'current-local-referee':'stepwise-local-referee'};
    const result=reduce(state,action,context);
    const appended=[{kind:'action',action,context,result}];
    let next=result.nextState;
    const upgrade=nextRule(next);
    if(upgrade){
      const boundary=activate(next,...upgrade,{profile:'pinned-original-rules-v1',bundleHash:ruleIdentity(upgrade[0]).bundleHash});
      appended.push(boundary.entry);next=boundary.next;
    }
    state=next;journal.push(...appended);
    return appended;
  }
  return {show,choose,verify(){const checked=replay(matchId,journal,tourEdition);return {journalEntries:journal.length,revision:checked.revision,stateHash:hashValue(checked)};}};
}

export function originalTourCardJournal(matchId,revision){
  const game=openMatch(matchId,[],true);
  return tour.actions.slice(0,revision).map(({action,resultHash})=>{
    const seat=action.seatId;
    const choice=game.show(seat).choices.find(item=>item.type===action.type && hashValue(item.payload)===hashValue(action.payload));
    if(!choice)throw Error('The archived CARD choice is unavailable.');
    const request={requestId:action.actionId,revision:action.expectedRevision,choiceId:choice.id};
    const [entry]=game.choose(seat,request);
    if(hashValue(entry.result)!==resultHash || hashValue(entry.action)!==hashValue(action))throw Error('The archived CARD journal does not match.');
    return {seat,request,entry};
  });
}
