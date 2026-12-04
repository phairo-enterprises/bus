import {functionalAxes,outsideWorks} from './works-lexicon.js';
import {replayDigest} from '../plate/replay-digest.js';

import {outsideBulletins,outsideIssueDate} from './outside-bulletins.js';
export {outsideBulletins,outsideIssueDate};
export const outsideNewsMix = Object.freeze({slots: 4, perPublisher: 2, perDisneyMarvel: 1});

// These are the three resident identities used by the newsroom's physical reader loop.
// Interests are authored simulation inputs, independent of critic, player and subscription totals.
const readers = [
  {id:'sandbox-B0998', interests:['co-op-campaign','team-objective','timed-command']},
  {id:'sandbox-B0999', interests:['journeying-party','weekly-episodes','anime-trailer','squad-defense']},
  {id:'sandbox-B1000', interests:['collision-boost','squad-defense','time-trial']}
];
const interestNames = {
  'co-op-campaign':'cooperative campaigns', 'team-objective':'team objectives', 'timed-command':'timed commands',
  'journeying-party':'traveling parties', 'weekly-episodes':'weekly episodes', 'anime-trailer':'anime previews',
  'squad-defense':'squad defense', 'collision-boost':'contact-triggered boosts', 'time-trial':'timed courses'
};
export const outsideReaderTopics=Object.freeze(Object.keys(interestNames));
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const dateOrder = (a,b) => compare(b.published,a.published) || compare(a.id,b.id);
const isDate = date => typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;

const disneyMarvel = name => /^(?:the walt disney company|walt disney|disney|marvel)(?:$|[ -])/i.test(name.trim());

function selectStories(stories,mix,limitedWorks) {
  const selected=[], franchises=new Set(), used=new Map();
  const brandKey='brand/disney-marvel';
  const capacity = group => group===brandKey ? mix.perDisneyMarvel : mix.perPublisher;
  const ranked=[...stories].sort(dateOrder).map(story=>{
    const publisher=story.publisherGroup.trim().toLowerCase();
    const groups=['publisher/'+(disneyMarvel(publisher)?'disney-marvel':publisher)];
    // Licensed games can have an unrelated publisher. The property's own brand also applies.
    if(limitedWorks.has(story.workId) || disneyMarvel(publisher))groups.push(brandKey);
    return {story,groups};
  }).filter(({groups})=>groups.every(group=>capacity(group)>0));
  function add({story,groups}) {
    if(selected.length>=mix.slots || franchises.has(story.franchise) ||
      groups.some(group=>(used.get(group)??0)>=capacity(group)))return;
    selected.push(story);
    franchises.add(story.franchise);
    for(const group of groups)used.set(group,(used.get(group)??0)+1);
  }
  // Reserve a place for each medium on a mixed desk, then fill remaining space in date order.
  // A limited publisher can still appear alone. Spare slots stay open once its limit is reached.
  if(mix.slots>=2 && new Set(ranked.map(({story})=>story.section)).size>1){
    for(const first of ranked){
      const partner=ranked.find(other=>first.story.section!==other.story.section &&
        first.story.franchise!==other.story.franchise &&
        first.groups.every(group=>!other.groups.includes(group) || capacity(group)>=2));
      if(partner){add(first);add(partner);break;}
    }
  }
  for(const candidate of ranked)add(candidate);
  return selected.sort(dateOrder);
}

function decide(story) {
  const decisions=readers.map(reader=>{
    const match=reader.interests.find(interest=>story.topics.includes(interest));
    return {readerId:reader.id, subscribed:Boolean(match),reason:match ? 'Follows '+interestNames[match]+'.' :
      'Passed. Follows '+reader.interests.map(interest=>interestNames[interest]).join(', ')+'.'};
  });
  return {workId:story.workId, bulletin:story, decisions, points:decisions.filter(d=>d.subscribed).length};
}

// Reconstruct actor state at an inclusive publication date. Each selected story replaces its
// franchise's earlier decision; seeing a different franchise leaves that subscription untouched.
// A missed front page, a second client, or a reread can never create an additional subscriber.
export function outsideNewsEdition({asOf=outsideIssueDate,bulletins=outsideBulletins,works=outsideWorks,mix=outsideNewsMix}={}) {
  if(!isDate(asOf))throw Error('Invalid outside newsroom edition date.');
  for(const key of ['slots','perPublisher','perDisneyMarvel']){
    if(!Number.isSafeInteger(mix[key]) || mix[key]<0)throw Error('Invalid outside newsroom edition limit.');
  }
  const catalog=new Map(works.map(work=>[work.id,work.medium]));
  const limitedWorks=new Set(works.filter(work=>work.brands?.some(disneyMarvel)).map(work=>work.id));
  const byWork=Object.fromEntries(works.map(work=>[work.id,{workId:work.id,bulletin:null,decisions:[],points:0}]));
  const days=new Map();
  for(const story of bulletins){
    const medium=catalog.get(story.workId);
    if(!medium || (medium==='game'?'games':medium==='anime'?'anime':null)!==story.section ||
      !isDate(story.published) || story.published>asOf)continue;
    if(!story.id || !story.franchise || !story.publisherGroup?.trim() || !Array.isArray(story.topics) ||
      !story.title || !story.subject || !story.source?.url?.startsWith('https://'))continue;
    if(!days.has(story.published))days.set(story.published,[]);
    days.get(story.published).push(story);
  }
  const featured=new Map();
  for(const date of [...days.keys()].sort(compare)){
    for(const story of selectStories(days.get(date),mix,limitedWorks)){
      // The bulletin names its exact subject. Its subscriptions follow one featured work/berth
      // per franchise. Moving the feature releases the old work's points and keeps its source.
      const previous=featured.get(story.franchise);
      if(previous && previous!==story.workId){
        byWork[previous]={...byWork[previous],decisions:[],points:0,supersededBy:story.workId};
      }
      featured.set(story.franchise,story.workId);
      byWork[story.workId]=decide(story);
    }
  }
  const latest=[...featured.values()].map(id=>byWork[id].bulletin);
  const selected=selectStories(latest,mix,limitedWorks);
  // Cache identity for the host bulletin and its reader. Same-date corrections
  // to evidence, identities, criteria, news or individual votes require a refresh.
  const revision=replayDigest(JSON.stringify([asOf,works,functionalAxes,selected,byWork]));
  return {asOf,revision,bulletins:selected,byWork};
}
