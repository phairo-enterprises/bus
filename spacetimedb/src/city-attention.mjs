import {museumGames} from '../../axiom-gauge/game-lexicon.js';
import {invalidateNewsroomRoster} from './newsroom-roster.mjs';
import {outsideWorks} from '../../axiom-gauge/works-lexicon.js';

const authored=new Map(museumGames.map(game=>[game.id,new Set(game.visits.map(([id])=>id))]));
const catalogIds=new Set(outsideWorks.map(work=>work.id));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=192&&id===id.trim()&&!/[\u0000-\u001f\u007f]/u.test(id);
const key=(...parts)=>JSON.stringify(parts);
const fail=(status,code,error)=>({status,code,error});
const bad=message=>fail(400,'city_attention_invalid',message);
const missing=()=>fail(404,'city_attention_missing','Choose a known compilation and published excerpt.');
const max=BigInt(Number.MAX_SAFE_INTEGER);

function definition(db,id) {
  if(!id.startsWith('gauge-')) return null;
  const entry=db.axiomEntry.id.find(id.slice(6));
  if(!entry)return null;
  const record=JSON.parse(entry.body);
  return record.type==='category'?record:null;
}
function published(db,id) {
  const plate=db.communityPlate.id.find(id);
  return plate&&db.editorPlate.id.find(id)&&JSON.parse(plate.counts).some(([,n])=>n>0);
}
function known(db,id) {
  if(authored.has(id)||catalogIds.has(id)||db.cityAttention.id.find(id)||published(db,id))return true;
  const category=definition(db,id);
  if(!category?.supporters)return false;
  const group=key('category',null,category.subject.normalize('NFKC').toLowerCase());
  for(const bucket of db.axiomRank.group.filter(group))if(bucket.supporters>category.supporters)return false;
  return true;
}
function acceptedDestination(db,id,destination){
  const game=[...authored].find(([,visits])=>visits.has(destination))?.[0];
  const publishedId=destination.startsWith('community/')?destination.slice(10):'';
  const work=game || (validId(publishedId)&&!catalogIds.has(publishedId)&&!authored.has(publishedId)&&
    published(db,publishedId)?publishedId:null);
  if(!work)return false;
  if(id===work)return true;
  const category=definition(db,id);
  if(!category)return false;
  for(const prefix of ['museum:series/','museum:game/']){
    const subject=(prefix+work).normalize('NFKC').toLowerCase();
    if(db.axiomEvidenceGroup.id.find(key(category.id,subject))?.count>0)return true;
  }
  return false;
}
function row(db,owner,id) {
  const stats=db.cityAttention.id.find(id);
  return {id,subscribers:Number(stats?.subscribers??0n),usage:Number(stats?.usage??0n),
    subscribed:Boolean(db.citySubscriber.id.find(key(owner,id)))};
}

/** Called only after the enclosing world_axiom_gauge procedure admits the authenticated seat.
 * A play is a successful entry reported by the gameplay client, independent of elapsed play
 * or competitive verification. The host binds it to a published destination and deduplicates
 * its receipt. Entry, passive presence, a review view, and a subscription are separate events.
 */
export function cityAttentionCommand(db,owner,p) {
  if(p.type==='cityAttention'){
    if(!Array.isArray(p.compilationIds)||p.compilationIds.length>32||!p.compilationIds.every(validId))
      return bad('Read up to 32 compilation IDs.');
    return {ok:true,scope:'shared',rows:[...new Set(p.compilationIds)]
      .filter(id=>known(db,id)).map(id=>row(db,owner,id))};
  }
  const id=p.compilationId;
  if(!validId(id)||!uuid.test(p.id))return bad('Supply a compilation and a fresh receipt UUID.');
  const visit=p.type==='cityVisit';
  if(!visit&&p.type!=='citySubscribe')return bad('Unknown city operation.');
  if(visit?!validId(p.destination):typeof p.enabled!=='boolean')return bad('Invalid compilation entry or subscription.');
  const instruction=key(p.type,id,visit?p.destination:p.enabled);
  const receipt=db.axiomRequest.id.find(p.id);
  if(receipt)return receipt.owner===owner&&receipt.instruction===instruction?JSON.parse(receipt.receipt):
    fail(409,'request_conflict','The receipt identifies a different participant or action.');
  if(!known(db,id)||visit&&!acceptedDestination(db,id,p.destination))return missing();
  const existing=db.cityAttention.id.find(id);
  const stats=existing?{...existing}:{id,subscribers:0n,usage:0n};
  const member=key(owner,id);
  if(visit){
    if(stats.usage>=max)return fail(409,'city_count_limit','The exact usage count is full.');
    stats.usage++;
  }else{
    const prior=Boolean(db.citySubscriber.id.find(member));
    if(prior!==p.enabled){
      if(p.enabled){
        if(stats.subscribers>=max)return fail(409,'city_count_limit','The exact subscription count is full.');
        db.citySubscriber.insert({id:member});stats.subscribers++;
      }else{
        if(stats.subscribers<=0n)throw Error('Compilation subscriber totals are inconsistent.');
        db.citySubscriber.id.delete(member);stats.subscribers--;
      }
    }
  }
  if(existing)db.cityAttention.id.update(stats);else db.cityAttention.insert(stats);
  if(visit || stats.subscribers!==(existing?.subscribers??0n))invalidateNewsroomRoster(db);
  const reply={ok:true,scope:'shared',rows:[row(db,owner,id)]};
  db.axiomRequest.insert({id:p.id,owner,instruction,receipt:JSON.stringify(reply)});
  return reply;
}
