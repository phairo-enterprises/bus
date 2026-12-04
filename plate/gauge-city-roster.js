import {gameFunctions, museumGames} from '../axiom-gauge/game-lexicon.js';
import {reviewEvidenceSummary} from '../axiom-gauge/community.mjs';
import {functionalAxes,outsideWorks} from '../axiom-gauge/works-lexicon.js';

const key = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const gameSubject = /^museum:(game|series|anime)\/[^/\s]+$/u;
const mediumForDefinition=new Map([...gameFunctions.map(term=>[term.id,'game']),
  ...functionalAxes.map(axis=>[axis.id,axis.medium])].map(([id,medium])=>['museum:function/'+id,medium]));
const catalog = () => museumGames.filter(game => game.visits?.[0] && game.sources?.length).map(game => ({
  id:game.id, title:game.title, series:game.series ?? (game.id === 'halo' ? 'Halo' : game.title),
  edition:game.edition, destination:game.visits[0][0], excerpt:game.excerpt,
  visits:game.visits.map(([id,label])=>({id,label}))
}));

function candidate(game) {
  if (!game || typeof game.id !== 'string' || !game.id.trim() || typeof game.title !== 'string' ||
      !game.title.trim() || typeof game.destination !== 'string' || !game.destination.trim()) return null;
  const explicit = key(game.subject);
  const visits=Array.isArray(game.visits)?game.visits.filter(v=>typeof v?.id==='string'&&typeof v?.label==='string'):[];
  if(!visits.some(v=>v.id===game.destination))visits.unshift({id:game.destination,label:'Visit '+game.title});
  return {id:game.id, title:game.series || game.title, workTitle:game.title, edition:game.edition ?? null,
    seriesId:game.seriesId ?? null, visits,
    series:game.series ?? null, destination:game.destination, visit:game.destination, excerpt:game.excerpt ?? null,
    subjects:[...new Set(['museum:game/'+key(game.id), 'museum:series/'+key(game.seriesId || game.id),
      ...(gameSubject.test(explicit) ? [explicit] : [])])], subscribers:count(game.subscribers), usage:count(game.usage)};
}

function compareAttention(a,b) {
  // This is a display priority for observed activity. Missing totals remain null on each row.
  // Positive subscriptions outrank any amount of play alone. There is no exchange rate.
  const observed = (left,right) => {
    if (left > 0 && right > 0) return right-left;
    if (left > 0) return -1;
    if (right > 0) return 1;
    return 0;
  };
  const left=a.attentionScope==='compilation'?a:(a.featuredMember??a);
  const right=b.attentionScope==='compilation'?b:(b.featuredMember??b);
  if ('residentSubscribers' in a || 'residentSubscribers' in b) {
    // A service may not know a newly published work yet. Its observed resident
    // support is a lower bound; keep the missing participant total on the row.
    const support = row => row.platePoints ?? row.residentSubscribers ?? row.subscribers;
    return observed(support(a), support(b)) || observed(left.usage,right.usage);
  }
  return observed(left.subscribers,right.subscribers) || observed(left.usage,right.usage);
}

function row(game,qualifications) {
  return {...game, subscribed:null,qualifiedBy:qualifications, basis:qualifications.map(q=>q.basis).join(' '),
    scope:qualifications.find(q=>q.kind==='gauge')?.scope??'authored'};
}

const functionsBySubject = new Map([...gameFunctions,...functionalAxes].map(term => ['museum:function/'+term.id,term.name]));
const genresByWork = new Map(museumGames.map(game => [game.id,game.terms.map(term=>'museum:function/'+term)]));
const outsideByWork = new Map(outsideWorks.map(work=>[work.id,work.claims
  .filter(claim=>claim.status==='present').map(claim=>'museum:function/'+claim.axisId)]));

// The winning definition identifies the represented function or genre. Generic
// review criteria can qualify a compilation without assigning a genre to it.
export function cityGenreProfile(compilation) {
  const represented = new Map();
  for (const reason of compilation.qualifiedBy ?? []) {
    const subject = key(reason.categorySubject);
    if (reason.kind === 'gauge' && /^museum:(function|genre)\/[^/\s]+$/u.test(subject)) {
      represented.set(subject, functionsBySubject.get(subject) ?? subject.slice(subject.indexOf('/')+1));
    }
  }
  const genres = [...represented].sort(([a],[b]) => compare(a,b));
  // Authored terms describe the entrance's playable excerpt in primary-first
  // order. For a collection use stable work IDs, independent of display rank.
  const works = compilation.members?.map(member=>member.id).sort(compare) ?? [compilation.id];
  for (const work of works) {
    const outside=compilation.outsideEdition ? outsideByWork.get(work)??[] : [];
    for (const subject of [...outside,...genresByWork.get(work)??[]]) {
      if (represented.has(subject)) continue;
      const name = functionsBySubject.get(subject);
      if (name) { represented.set(subject,name); genres.push([subject,name]); }
    }
  }
  return {id:compilation.id, genres:genres.map(([id,label])=>({id,label})),
    subscribers:count(compilation.subscribers), usage:count(compilation.usage),
    ...(compilation.outsideEdition?{outsideEdition:compilation.outsideEdition,outsideRevision:compilation.outsideRevision,
      participantSubscribers:compilation.participantSubscribers,residentSubscribers:compilation.residentSubscribers,
      platePoints:compilation.platePoints}:{})};
}

export function authoredCityExamples() {
  const authored=new Map(museumGames.map(game=>[game.id,game]));
  return catalog().map(candidate).map(game=>{
    const entry=authored.get(game.id);
    const functions=gameFunctions.filter(term=>entry.terms.includes(term.id)).map(term=>term.name);
    return row(game,[{kind:'authored-example',functions,references:entry.sources.map(source=>source.url),
      basis:'Authored playable example for '+functions.join(' and ')+': '+entry.excerpt+'. '+entry.adaptation}]);
  });
}

function* readCatalog(read) {
  const definitions=new Map(), groups=new Map(), seen=new Set();
  const deviceReviews=new Set();
  let offset=0,scope;
  do {
    const page=yield* read({type:'summary',offset});
    scope=page.scope;
    if(!Array.isArray(page.categories)||!Array.isArray(page.reviews)) throw Error('Incomplete Gauge catalog.');
    for(const entry of [...page.categories,...page.reviews]){
      if(!entry?.id||seen.has(entry.id))throw Error('Inconsistent shared Gauge catalog.');
      seen.add(entry.id);
    }
    for(const item of page.categories)if(item.type==='category')definitions.set(item.id,item);
    for(const item of page.reviews) {
      const subject=key(item.subject);
      if(item.type!=='review'||!gameSubject.test(subject))continue;
      if(scope==='device'&&item.sample===false)deviceReviews.add(item.id);
      if(!groups.has(item.categoryId))groups.set(item.categoryId,new Map());
      const subjects=groups.get(item.categoryId);
      if(!subjects.has(subject))subjects.set(subject,new Set());
      subjects.get(subject).add(item.id);
    }
    const next=page.nextOffset;
    if(next!=null&&(!Number.isSafeInteger(next)||next<=offset||next!==seen.size))throw Error('Invalid Gauge catalog page.');
    offset=next;
  }while(offset!=null);
  return {definitions,groups,scope,deviceReviews};
}

function* evidence(read,categoryId,subject,expectedIds,data) {
  const rows=[],ids=new Set();
  let offset=0;
  const total=expectedIds.size;
  do {
    // Freeze each immutable evidence group at the catalog boundary. A new submission
    // during pagination belongs to the next refresh, across all compared subjects.
    const page=yield* read({type:'evidence',categoryId,subject,offset,limitTotal:total});
    if(page.scope!==data.scope||page.categoryId!==categoryId||key(page.subject)!==subject||
        !Number.isSafeInteger(total)||total<0||page.total!==total||!Array.isArray(page.reviews))
      throw Error('Incomplete shared Gauge evidence.');
    for(const review of page.reviews){
      if(review?.type!=='review'||!expectedIds.has(review.id)||ids.has(review.id)||review.categoryId!==categoryId||key(review.subject)!==subject)
        throw Error('Inconsistent shared Gauge evidence.');
      ids.add(review.id);rows.push(review);
    }
    if(page.nextOffset===null){
      if(rows.length!==total)throw Error('Incomplete shared Gauge evidence.');
      break;
    }
    if(page.nextOffset!==rows.length||page.nextOffset<=offset||page.nextOffset>=total)
      throw Error('Invalid Gauge evidence page.');
    offset=page.nextOffset;
  }while(true);
  const submitted=data.scope==='device'?rows.filter(review=>data.deviceReviews.has(review.id)):rows;
  return reviewEvidenceSummary(submitted,{categoryId,subject,complete:true});
}

function compilations(authored,games,qualifications) {
  const groups=new Map(),selected=new Set();
  for(const [gameId,reasons] of qualifications){
    for(const reason of reasons){
      if(!groups.has(reason.categoryId))groups.set(reason.categoryId,new Map());
      const members=groups.get(reason.categoryId);
      if(!members.has(gameId))members.set(gameId,[]);
      members.get(gameId).push(reason);
    }
    selected.add(gameId);
  }
  const results=authored.filter(example=>!selected.has(example.id)).map(example=>row(games.get(example.id),example.qualifiedBy));
  const singles=new Map();
  for(const [categoryId,group] of groups){
    const members=[...group].map(([id,reasons])=>row(games.get(id),reasons)).sort(compareAttention);
    const first=members[0];
    const series=new Set(members.map(member=>member.seriesId || key(member.series) || member.id));
    if(series.size===1){
      const seriesKey=first.seriesId || key(first.series) || first.id;
      if(!singles.has(seriesKey))singles.set(seriesKey,new Map());
      for(const member of members){
        const works=singles.get(seriesKey);
        if(works.has(member.id))works.get(member.id).qualifiedBy.push(...member.qualifiedBy);
        else works.set(member.id,member);
      }
      continue;
    }
    const reasons=members.flatMap(member=>member.qualifiedBy);
    const title=reasons[0].category;
    const visits=uniqueVisits(members),destination=visits[0]?.id??null;
    results.push({...row(first,reasons),id:'gauge-'+categoryId,title,series:null,seriesId:null,workTitle:first.workTitle,
      members,visits,destination,visit:destination,kind:'functional-compilation',subscribers:null,usage:null,
      featuredMember:{id:first.id,subscribers:first.subscribers,usage:first.usage},
      basis:members.map(member=>member.workTitle+' — '+member.basis).join(' ')});
  }
  for(const works of singles.values()){
    const members=[...works.values()].sort(compareAttention),first=members[0];
    const reasons=members.flatMap(member=>member.qualifiedBy);
    const result=row(first,reasons);
    const visits=uniqueVisits(members),destination=visits[0]?.id??null;
    results.push({...result,id:first.seriesId||first.id,kind:'series-compilation',members,visits,destination,visit:destination,
      ...(members.length>1?{subscribers:null,usage:null,featuredMember:{id:first.id,subscribers:first.subscribers,usage:first.usage}}:{})});
  }
  return results.sort((a,b)=>compareAttention(a,b) || Number(b.scope!=='authored')-Number(a.scope!=='authored'));
}

function uniqueVisits(members) {
  return [...new Map(members.flatMap(member=>member.visits).map(visit=>[visit.id,visit])).values()];
}

export function applyCityAttention(rows,attention) {
  const get=id=>attention instanceof Map?attention.get(id):attention?.[id];
  return rows.map(row=>{
    const metric=get(row.id);
    if(!metric)return row;
    return {...row,subscribers:count(metric.subscribers)??row.subscribers,usage:count(metric.usage)??row.usage,
      subscribed:typeof metric.subscribed==='boolean'?metric.subscribed:(row.subscribed??null),
      // An actual compilation total is preferable to its featured constituent's counts.
      ...(count(metric.subscribers)!==null&&count(metric.usage)!==null?{attentionScope:'compilation'}: {})};
  }).sort((a,b)=>compareAttention(a,b)||Number(b.scope!=='authored')-Number(a.scope!=='authored'));
}

function addOutsideWorks(authored,games) {
  for (const work of outsideWorks) {
    const mounted=games.get(work.id);
    if (mounted) continue;
    const entry={id:work.id,title:work.title,workTitle:work.title,edition:work.edition,
      series:work.series,seriesId:null,visits:[],destination:null,visit:null,excerpt:null,
      subjects:[work.medium==='anime'?'museum:anime/'+work.id:'museum:game/'+work.id],
      subscribers:null,usage:null};
    games.set(entry.id,entry);
    authored.push(row(entry,[{kind:'outside-catalog',references:[...new Set(work.claims.map(claim=>claim.source.url))],
      basis:work.edition+' · Outside '+(work.medium==='anime'?'anime':'game')+' catalog.'}]));
  }
}

function addResidentSupport(rows,edition) {
  return rows.map(entry=>{
    const supporters=new Set();
    const works=entry.members??[entry];
    for(const work of works){
      for(const decision of edition.byWork[work.id]?.decisions??[]){
        if(decision.subscribed)supporters.add(decision.readerId);
      }
    }
    const points=supporters.size;
    const participants=count(entry.subscribers);
    const total=participants===null?null:count(participants+points);
    return {...entry,outsideEdition:edition.asOf,outsideRevision:edition.revision,
      residentSubscribers:points,participantSubscribers:participants,platePoints:total,
      subscribers:total};
  }).sort((a,b)=>compareAttention(a,b)||Number(b.scope!=='authored')-Number(a.scope!=='authored'));
}

// Every read is performed by the supplied authority. The browser awaits each
// page; the host reads the same pages synchronously within one transaction.
function* selectCityExamples({call,getScope,communityGames=[],attention,readAttention,outsideEdition}={},sharedOnly=false) {
  const authored=authoredCityExamples();
  const games=new Map(catalog().map(candidate).map(game=>[game.id,game]));
  if(outsideEdition)addOutsideWorks(authored,games);
  for(const published of communityGames){
    const game=candidate(published);if(!game)continue;
    // A community title cannot take ownership of an authored destination through a matching name.
    // An explicit shared game ID may supply its observed attention while retaining the authored visit.
    if(games.has(game.id)){
      const existing=games.get(game.id);
      if(existing.destination===game.destination)games.set(game.id,{...existing,subscribers:game.subscribers,usage:game.usage});
    }else games.set(game.id,game);
  }
  const qualified=new Map();
  const origin=getScope?.();
  function* finish(){
    const rows=compilations(authored,games,qualified);
    const known=readAttention?yield readAttention(rows.map(row=>row.id)):attention;
    if(origin!==getScope?.())throw Error('Gauge connection changed during city selection.');
    const observed=known?applyCityAttention(rows,known):rows;
    return outsideEdition?addResidentSupport(observed,outsideEdition):observed;
  }
  if(!call)return yield* finish();
  let scope;
  function* read(packet){
    if(origin!==getScope?.())throw Error('Gauge connection changed during city selection.');
    const page=yield call(packet);
    if(origin!==getScope?.()||scope&&page?.scope!==scope)throw Error('Gauge connection changed during city selection.');
    if(!['shared','device'].includes(page?.scope) || sharedOnly && page.scope!=='shared')throw Error(page?.error || 'Shared Gauge unavailable.');
    scope=page.scope;
    return page;
  }
  const data=yield* readCatalog(read);
  const bySubject=new Map();
  for(const game of games.values())for(const s of game.subjects){
    if(!bySubject.has(s))bySubject.set(s,[]);
    bySubject.get(s).push(game);
  }
  for(const categoryId of [...data.groups.keys()].sort(compare)){
    const category=data.definitions.get(categoryId);
    if(!category)throw Error('A referenced Gauge definition is missing.');
    // Definition supporters select this criterion within its own subject. A positive tie
    // elects every tied definition. Review supporters never become subscribers to a game.
    if(category.selected!==true || category.rank!==1 || !(count(category.supporters)>0))continue;
    const discovered=data.groups.get(categoryId);
    const medium=mediumForDefinition.get(key(category.subject));
    const subjects=[...discovered.keys()].filter(subject=>!medium ||
      (subject.startsWith('museum:anime/')?'anime':'game')===medium).sort(compare);
    if(!subjects.some(subject=>bySubject.has(subject)))continue;
    // Include games without a playable excerpt in the comparison. A runner-up must not
    // acquire first place just because the actual winner has no reachable destination yet.
    const reports=[];
    for(const subject of subjects)reports.push(yield* evidence(read,categoryId,subject,discovered.get(subject),data));
    for(const lens of ['timely','timeless']){
      const known=reports.filter(report=>report[lens].mean!==null);
      if(!known.length)continue;
      const high=known.reduce((largest,report)=>Math.max(largest,report[lens].mean),-Infinity);
      const winners=known.filter(report=>report[lens].mean===high);
      for(const report of winners)for(const game of bySubject.get(report.subject)??[]){
        if(!qualified.has(game.id))qualified.set(game.id,[]);
        qualified.get(game.id).push({kind:'gauge',scope:data.scope,categoryId,category:category.title,categorySubject:category.subject,
          categorySupporters:category.supporters,categoryRank:category.rank,lens,subject:report.subject,
          ...(data.scope==='device'?{sampleDefinition:category.sample===true}:{}),
          mean:high,sourceCount:report.sourceCount,rank:1,tied:winners.length>1,rankedSubjects:known.length,
          references:report.inputs.map(input=>input.reference),
          basis:(data.scope==='device'?'Device practice. ':'Shared World. ')+(winners.length>1?'Joint first':'First')+' among '+known.length+' scored entries for '+category.title+
            ' ('+lens+'), '+Number(high.toFixed(3))+'/4 from '+report.sourceCount+' cited source(s).'});
      }
    }
  }
  return yield* finish();
}

export async function readCityExamples(options) {
  const selection=selectCityExamples(options);
  let step=selection.next();
  while(!step.done)step=selection.next(await step.value);
  return step.value;
}

export function readSharedCityExamples(options) {
  if(typeof options?.call!=='function')throw Error('A shared Gauge transaction is required.');
  const selection=selectCityExamples(options,true);
  let step=selection.next();
  while(!step.done){
    if(typeof step.value?.then==='function')throw Error('A shared Gauge transaction must read synchronously.');
    step=selection.next(step.value);
  }
  return step.value;
}
