import {outsideWorks,functionalAxes,genreQuestions,rankWorks} from '../axiom-gauge/works-lexicon.js';
import {outsideNewsEdition} from '../axiom-gauge/works-news.js';

const mediumNames={game:'Games',anime:'Anime'};
const byId=id=>outsideWorks.find(work=>work.id===id);
const count=value=>Number.isSafeInteger(value)&&value>=0;

// Compilation IDs survive berth changes. A berth's ID ("halo" or "gears")
// identifies the physical foundation and must never select an unrelated work.
export function cataloguedCityWorks(place){
  const members=place?.exampleRow?.members??[];
  return outsideWorks.filter(work=>work.id===place?.exampleId || members.some(member=>member.id===work.id));
}

export function openOutsideWorks({openDialog,tex,button,link,list,back,assessments,placeFor,
  attention,getScope,locate,atDesk=false,edition=outsideNewsEdition()},initialId){
  function page(title,...items){
    const body=list(...items);
    openDialog('outside-works',title,body);
    return body;
  }
  const paragraph=value=>tex('p',value);
  const heading=value=>tex('h3',value);
  function source(label,url){
    const control=link(label,url);
    control.target='_blank';control.rel='noopener noreferrer';
    return control;
  }
  function home(){
    page('Outside works',...Object.entries(mediumNames).map(([id,label])=>button(label,()=>browse(id))),
      button('Culture desk · '+edition.asOf,news),button('Back',back));
  }
  function browse(medium){
    page(mediumNames[medium],button('Compare by function',()=>axes(medium)),
      ...(medium==='game'?[button('Genre questions',questionIndex),button('Browse Metacritic groupings',groups)]:[]),
      ...outsideWorks.filter(work=>work.medium===medium).map(work=>
        button(work.title,()=>detail(work,()=>browse(medium)))),
      button('All outside works',home));
  }
  function questionIndex(){
    page('Genre questions',...genreQuestions.map(question=>button(question.name,()=>questionPage(question))),
      button('Back to games',()=>browse('game')));
  }
  function questionPage(question){
    const here=()=>questionPage(question);
    const criteria=question.axes.map(id=>functionalAxes.find(axis=>axis.id===id));
    page(question.name,paragraph(question.guidance),
      ...criteria.map(axis=>button(axis.name,()=>ranking(axis,here))),
      button('All genre questions',questionIndex));
  }
  function groups(){
    const games=outsideWorks.filter(work=>work.medium==='game' && work.discovery);
    const labels=[...new Set(games.map(work=>work.discovery.label))].sort();
    function group(label){
      page(label,...games.filter(work=>work.discovery.label===label).map(work=>
        button(work.title,()=>detail(work,()=>group(label)))),
        button('Compare by function',()=>axes('game')),button('Back to Metacritic groupings',groups));
    }
    page('Metacritic groupings',...labels.map(label=>button(label,()=>group(label))),
      button('Back to games',()=>browse('game')));
  }
  function axes(medium){
    page('Compare '+mediumNames[medium].toLowerCase()+' by function',
      ...functionalAxes.filter(axis=>axis.medium===medium).map(axis=>
        button(axis.name,()=>ranking(axis,()=>axes(medium)))),
      button('Back to '+mediumNames[medium].toLowerCase(),()=>browse(medium)));
  }
  function ranking(axis,previous){
    const rows=rankWorks(axis.id),here=()=>ranking(axis,previous);
    const matches=rows.filter(row=>row.rank!=null);
    const unknown=rows.filter(row=>!row.claim);
    const absent=rows.filter(row=>row.claim?.status==='absent');
    const titleButton=row=>button(row.work.title,()=>comparison(row.work,axis,here));
    page(axis.name,paragraph(axis.test),
      ...(matches.length?matches.map(row=>{
        const value=row.claim.value;
        const metric=axis.unit && value!=null?' · '+value+' '+axis.unit:'';
        return button('#'+row.rank+' · '+row.work.title+metric,()=>comparison(row.work,axis,here));
      }):[paragraph('No documented matches in this edition.')]),
      ...(absent.length?[heading('Documented absence'),...absent.map(titleButton)]:[]),
      ...(unknown.length?[heading('Unassessed'),...unknown.map(titleButton)]:[]),
      button('Community definitions and rankings',()=>assessments(axis,null,here)),button('Back',previous));
  }
  function comparison(work,axis,previous){
    const claim=work.claims.find(item=>item.axisId===axis.id);
    const here=()=>comparison(work,axis,previous);
    page(work.title,heading(axis.name),paragraph(work.edition),paragraph(axis.test),
      ...(claim?[paragraph((claim.status==='absent'?'Documented absence. ':'')+claim.detail),
        source(claim.source.title,claim.source.url)]:[paragraph('This edition has no assessment for this function.')]),
      button('Assess this work',()=>assessments(axis,work,here)),
      button('Compare this function',()=>ranking(axis,here)),button('Back',previous));
  }
  function news(){
    page('Culture desk · '+edition.asOf,
      ...edition.bulletins.map(story=>button(story.title,()=>bulletin(story,news))),button('All outside works',home));
  }
  function bulletin(story,previous){
    const work=byId(story.workId);
    page(story.title,paragraph(story.subject+' · '+story.published),source(story.source.title,story.source.url),
      ...(work?[button('Inspect '+work.series,()=>detail(work,()=>bulletin(story,previous)))]:[]),
      button('Back',previous));
  }
  function responses(work,previous){
    const record=edition.byWork[work.id],story=record?.bulletin;
    const successor=byId(record?.supersededBy);
    page('Resident responses · '+work.series,
      ...(story?[button((successor?'Previous bulletin · ':'')+story.title,()=>bulletin(story,()=>responses(work,previous)))]:[]),
      ...((record?.decisions??[]).map(decision=>paragraph(decision.readerId+' · '+
        (decision.subscribed?'Subscribed':'Passed')+' · '+decision.reason))),
      ...(successor?[button('Current featured work · '+successor.title,()=>detail(successor,()=>responses(work,previous)))]:[]),
      ...(!record?.decisions?.length&&!successor?[paragraph('No resident decisions recorded in this edition.')]:[]),
      button('Back',previous));
  }
  function detail(work,previous){
    const record=edition.byWork[work.id],here=()=>detail(work,previous);
    const story=record?.bulletin;
    const successor=byId(record?.supersededBy);
    const activity=paragraph(''),notice=paragraph(''),scope=getScope();
    notice.setAttribute?.('role','status');notice.hidden=true;
    let participant=null,pending=true;
    function status(message){
      notice.textContent=message;notice.hidden=!message;
    }
    const toggle=button('Subscribe to this work',async()=>{
      if(!scope || getScope()!==scope){showActivity(null);status('The session changed. Refresh activity.');return;}
      if(pending || participant===null)return;
      const desired=!participant;
      pending=true;toggle.disabled=true;refresh.hidden=true;status('');
      try{
        const receipt=await attention.subscribe(work.id,desired);
        showActivity(receipt.rows?.find(row=>row.id===work.id),receipt.scope);
      }catch{
        // The write may have reached the host before its reply was lost.
        // Read the current state before offering another explicit change.
        await readActivity();
        if(scope===getScope())status(participant===desired?'Subscription confirmed on refresh.':
          participant===null?'Subscription status unavailable. Refresh activity.':'No subscription change recorded. Try again.');
      }
    });
    const refresh=button('Refresh activity',here);
    function showActivity(row,scopeName){
      pending=false;
      const currentScope=scope && scope===getScope();
      const known=currentScope && count(row?.subscribers);
      participant=currentScope && typeof row?.subscribed==='boolean'?row.subscribed:null;
      const residentPoints=record?.points;
      const total=known && count(residentPoints)?residentPoints+row.subscribers:null;
      const label=scopeName==='device'?'Participant subscriptions on this device':
        scopeName==='shared'?'Participant subscriptions in this world':'Participant subscriptions';
      activity.textContent=label+' · '+(known?row.subscribers:'unknown')+' · Resident subscriptions · '+
        (count(residentPoints)?residentPoints:'unknown')+' · Plate points · '+(count(total)?total:'unknown');
      toggle.textContent=participant?'Unsubscribe from this work':'Subscribe to this work';
      toggle.disabled=participant===null;refresh.hidden=participant!==null;
      if(scope!==getScope())status('The session changed. Refresh activity.');
    }
    async function readActivity(){
      if(!scope || scope!==getScope()){showActivity(null);return;}
      try{
        const rows=await attention.read([work.id]),row=rows.get(work.id);
        showActivity(row,row?.scope);
      }catch{showActivity(null);}
    }
    showActivity(null);toggle.disabled=true;
    const documented=work.claims.map(claim=>functionalAxes.find(axis=>axis.id===claim.axisId)).filter(Boolean);
    const location=paragraph('');
    const travel=button('',()=>{
      const current=refreshPlacement();
      if(!current?.exampleActive){
        status(scope!==getScope()?'The session changed. Refresh activity.':'This work has left the displayed selection.');
        return;
      }
      locate(current);
    });
    function refreshPlacement(){
      const current=scope && scope===getScope()?placeFor(work.id):null;
      travel.hidden=!current?.exampleActive;
      travel.textContent=atDesk?'Show on forecast table':'Visit '+(current?.name??work.title);
      location.textContent=travel.hidden?'No active map placement reported for this work.':'On the map · '+current.name;
      if(current && Object.hasOwn(current,'hostOutsideRevision') && current.hostOutsideRevision!==edition.revision){
        location.textContent+=' The shared host has not published plate motion for this culture desk edition.';
      }
      return current;
    }
    refreshPlacement();
    const body=page(work.title,paragraph(work.edition),
      ...(work.discovery?[source('Metacritic grouping · '+work.discovery.label,work.discovery.url)]:[]),
      heading('Functional evidence'),...documented.map(axis=>button(axis.name,()=>comparison(work,axis,here))),
      button('All '+mediumNames[work.medium].toLowerCase()+' comparisons',()=>axes(work.medium)),
      heading('News and subscriptions'),
      ...(story?[button((successor?'Previous bulletin · ':'')+story.title,()=>bulletin(story,here))]:[]),
      ...(successor?[button('Current featured work · '+successor.title,()=>detail(successor,here))]:[]),
      location,activity,notice,button('Inspect resident decisions',()=>responses(work,here)),toggle,refresh,travel,
      button('All outside works',home),button('Back',previous));
    body.refreshPlacement=refreshPlacement;
    if(scope){pending=true;refresh.hidden=true;void readActivity();}
  }
  const first=byId(initialId);
  if(first)detail(first,back);else home();
}
