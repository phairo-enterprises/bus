/** Draft8 FL07/08 over accepted first-release actions. Read-only original dialogue.
 * Source records are the receipts; arrival, inspecting UI and world phase alone
 * cannot invent performance, co-presence, a task occurrence or new knowledge. */
import {STORY_RELEASE_FIXTURE} from '../../experiments/object-local-motion/story-release-state.mjs';
import {bitsToVector} from '../../experiments/object-local-motion/fp32-wire.mjs';
const scenes={
 INTERRUPT_FEED:{sceneId:'FL07',label:'Buried Pump · interrupt the feed',lines:[{speaker:'ACTION',text:'The feed control stays interrupted after the hand leaves it.'}]},
 STABILIZE_REGULATOR:{sceneId:'FL07',label:'Buried Pump · stabilize the regulator',lines:[{speaker:'ACTION',text:'The regulator remains stable. The final release is a separate operation.'},{speaker:'HERO',text:"It's clear."}]},
 RELEASE_GATE:{sceneId:'FL08',label:'Buried Pump · the first release',lines:[{speaker:'ACTION',text:'The outside gate is open. The control stays spent.'},{speaker:'HERO',text:"It's open."}]}
};
export function firstDungeonJournal(r){const who=r.bodies.avatar.id,steps=r.storyRelease.steps;return steps.filter(e=>e.actorID===who).map(e=>{
 const i=steps.indexOf(e),f=STORY_RELEASE_FIXTURE.steps[i],s=scenes[e.type],p=bitsToVector(e.positionBits),anchor=f&&bitsToVector(f.positionBits);
 if(!f||e.type!==f.type||e.ordinal!==i+1||e.objectId!==f.objectId||!Number.isSafeInteger(e.sequence)||e.sequence<1||typeof e.actionID!=='string'||Math.abs(p.u-anchor.u)>1||Math.abs(p.v-anchor.v)>1||i>0&&e.sequence<=steps[i-1].sequence)throw Error('FIRST_DUNGEON_RECEIPT');
 return {...structuredClone(e),...structuredClone(s),interactionId:e.type,variant:'actual-own-operation',source:'Draft8 FL07/FL08 + accepted STORY_RELEASE_FIXTURE step',scope:'Recorded action, not live speech or a new award.'};
 });}
export function latestFirstDungeonScene(r){return firstDungeonJournal(r).at(-1)??null;}
