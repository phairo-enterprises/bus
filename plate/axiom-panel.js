import {reviewEvidenceSummary} from '../axiom-gauge/community.mjs';
import {explainCustody, hashReplay, replayBytes} from '../axiom-gauge/custody.mjs';

const dom=(tag,text)=>{
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  return element;
};
function button(label,onClick){
  const element=dom('button',label);
  element.type='button';
  element.onclick=onClick;
  return element;
}
function field(form,label,{multiline=false,ratings=false,limit=120,initial='',optional=false}={}){
  const wrapper=dom('label',label);
  const input=dom(ratings?'select':multiline?'textarea':'input');
  if(ratings){
    for(const value of ['',0,1,2,3,4]){
      const option=dom('option',value===''?'Unknown':String(value));
      option.value=String(value);input.append(option);
    }
  }else{input.required=!optional;input.maxLength=limit;input.value=initial;}
  wrapper.className='field-label';wrapper.append(input);form.append(wrapper);
  return input;
}
const kindLabels={
  'view':'View','subscriber':'Subscription','measured-view-cost':'Viewing cost',
  'view-cost-covered':'Viewing cost covered','donation':'Super subscription','redirected':'Redirected resources'
};
function measured(value,summary){
  if(value==null)return 'Unknown';
  const decimals=summary.decimals??0,unit=summary.unit??'resource units';
  if(!Number.isInteger(decimals)||decimals<0||decimals>20||!/^\d+$/.test(String(value)))return 'Unknown';
  const digits=String(value).padStart(decimals+1,'0');
  return (decimals?digits.slice(0,-decimals)+'.'+digits.slice(-decimals):digits)+' '+unit;
}
function metrics(entry,summary){
  const amount=value=>measured(value,summary);
  const rank=entry.rank==null?'Unselected':entry.selected?'Leading · rank 1':'Rank '+entry.rank;
  const list=[
    ['selection','Community selection',rank,'One subscription per audience member. Equal positive support shares a rank within the same comparison.'],
    ['support','Subscribers',entry.supporters,'Distinct viewers currently supporting this submission.'],
    ['views','Unsubscribed views',entry.unsubscribedViews,'Viewing without subscribing leaves these viewers’ measured resources available to direct elsewhere.'],
    ['cover','Covered viewing costs',amount(entry.viewingCostCovered),'The sum of viewing costs paid through ordinary and super subscriptions.'],
    ['donations','Super subscriptions',amount(entry.donations),'Additional resources donated above the cost of viewing.'],
    ['redirected','Redirected resources',amount(entry.redirected),'Resources directed here from the viewer’s unused allocations.'],
    ['unknown','Unpriced views',entry.unknownViewCosts,'A view whose cost is unknown cannot be counted as paid.']
  ];
  if(entry.type==='review'){
    list.unshift(['timely','Timely',entry.timely==null?'Unknown':entry.timely+' / 4',entry.description],
      ['timeless','Timeless',entry.timeless==null?'Unknown':entry.timeless+' / 4',entry.description]);
  }
  const custody=explainCustody({objectId:entry.id});
  list.push(['storage','Direct storage requirement','Unknown',custody.explanation]);
  return list;
}

// Navigation drives both the dialog and the six selectable objects in the courtyard.
// A catalogue read never records a view. A person opens a particular submission to view it.
export function createAxiomPanel({call,getScope,setBoard,open,returnToWorld,reviewableGames}){
  const root=dom('section'),status=dom('p'),body=dom('div');
  root.className='axiom-panel';status.setAttribute('role','status');body.className='menu-list';
  root.append(status,body);
  let scope,route={name:'catalog',offset:0},summary,entry,parts,serial=0,pending=false,retry=null;
  let actions=new Map();
  const current=(revision,origin)=>revision===serial&&origin===getScope();
  function board(title,rows){
    actions=new Map(rows.map((row,i)=>[String(i),row.run]));
    setBoard({title,items:rows.map(({label,value,kind},i)=>({id:String(i),label,value,kind}))});
  }
  function action(label,run,value='',kind='category'){return {label,run,value:String(value),kind};}
  function appendRows(rows){
    for(const row of rows)body.append(button(row.label+(row.value?' · '+row.value:''),row.run));
  }
  function change(next){
    if(pending)return;
    route=next;retry=null;return load();
  }
  function catalog(offset=0){return change({name:'catalog',offset});}
  function details(targetId,offset=0){return change({name:'entry',targetId,offset});}
  function openEntry(id){
    if(pending)return;
    return submit({type:'view',targetId:id},()=>{route={name:'entry',targetId:id,offset:0};});
  }
  async function submit(packet,after){
    if(pending)return;
    const origin=getScope(),key=JSON.stringify(packet);
    if(origin!==scope){syncScope();return;}
    if(retry?.key!==key)retry={key,id:crypto.randomUUID()};
    pending=true;body.inert=true;status.textContent='Recording…';
    try{
      const response=await call({...packet,id:retry.id});
      if(origin!==getScope())return;
      retry=null;after?.(response);await load();
    }catch(error){if(origin===getScope())status.textContent=error.message;}
    finally{if(origin===getScope()){pending=false;body.inert=false;}}
  }
  function viewingLabel(item){
    return item.supporters+' subscriber'+(item.supporters===1?'':'s')+(item.selected?' · leading':'');
  }
  function scopeLine(){
    if(summary.scope==='shared')return 'Shared world · '+measured(summary.viewer.available,summary)+' available.';
    return 'Device practice · '+measured(summary.viewer.available,summary)+' of 65,536 available. One payload byte measures one byte of the submitted record.'+
      (summary.persistent===false?' This session uses temporary storage.':'');
  }
  function contributionValue(row){
    return row.kind==='view'||row.kind==='subscriber'?String(row.amount):measured(row.amount,summary);
  }
  function drawCatalog(){
    body.append(dom('p','Choose a comparison, or submit a new category. Subscriptions select the leading gauge for each subject.'));
    const rows=[...summary.categories,...summary.reviews].map(item=>action(item.title,()=>openEntry(item.id),item.subject+' · '+viewingLabel(item),item.type));
    if(!rows.length)body.append(dom('p','No submissions on this page.'));
    if(route.offset)rows.push(action('Previous submissions',()=>catalog(Math.max(0,route.offset-24))));
    if(summary.nextOffset!=null)rows.push(action('More submissions',()=>catalog(summary.nextOffset)));
    appendRows(rows);
    const create=action('Submit a category',()=>edit(null));rows.push(create);body.append(button(create.label,create.run));
    body.append(button('Private receipt history',()=>change({name:'history',offset:0})));
    board('Axiom Gauge',rows);
  }
  function edit(parent,draft={}){
    ++serial;
    route={name:'edit',targetId:parent?.id};body.replaceChildren();
    const form=dom('form');form.className='menu-list';
    body.append(dom('h3',parent?'Review in '+parent.title:'Submit a category'),form);
    const subject=field(form,parent?'Work being reviewed':'Comparison subject',{initial:draft.subject??(parent?'':'Video games')});
    const games=parent?reviewableGames?.():null;
    if(games?.length){
      const choices=dom('datalist');
      choices.id='published-game-review-subjects';
      for(const game of games){
        const option=dom('option',game.title);option.value='museum:game/'+game.id;
        choices.append(option);
      }
      subject.setAttribute('list',choices.id);form.append(choices);
    }
    const title=field(form,parent?'Review title':'Category name',{initial:draft.title??''});
    const basis=field(form,parent?'Review and evidence':'What qualifies for this category?',{multiline:true,limit:2000,initial:draft.description??''});
    const outlet=parent&&field(form,'Source or outlet (optional)',{optional:true});
    const reference=parent&&field(form,'Original review reference (optional)',{optional:true,limit:512});
    const timely=parent&&field(form,'Timely · current usefulness',{ratings:true});
    const timeless=parent&&field(form,'Timeless · lasting value',{ratings:true});
    const send=dom('button',parent?'Publish review':'Publish category');send.type='submit';form.append(send);
    form.onsubmit=e=>{
      e.preventDefault();
      const data={type:parent?'review':'category',subject:subject.value,title:title.value,description:basis.value};
      if(parent)Object.assign(data,{categoryId:parent.id,timely:timely.value===''?null:Number(timely.value),timeless:timeless.value===''?null:Number(timeless.value)});
      if(parent&&(outlet.value.trim()||reference.value.trim())){
        if(!outlet.value.trim()||!reference.value.trim()){status.textContent='Include both the outlet and its original review reference.';return;}
        data.source={outlet:outlet.value,reference:reference.value};
      }
      void submit(data,result=>{route={name:'entry',targetId:result.receipt,offset:0};});
    };
    if(!returnToExhibit)body.append(button('Back',()=>parent?details(parent.id):catalog()));
  }
  function contributionForm(what,type,maximum){
    const form=dom('form');form.className='menu-list';
    const input=field(form,what+' amount in '+(summary.decimals?'smallest '+summary.unit+' units':summary.unit),{limit:20});
    input.inputMode='numeric';input.pattern='[1-9][0-9]*';
    const send=dom('button',what);send.type='submit';form.append(send);
    if(BigInt(maximum??0)<=0n)send.disabled=true;
    form.onsubmit=e=>{
      e.preventDefault();
      const amount=Number(input.value);
      if(!Number.isSafeInteger(amount)||amount<1){status.textContent='Enter a positive whole number within the supported range.';return;}
      void submit({type,targetId:entry.id,amount});
    };
    return form;
  }
  function drawEntry(){
    const data=entry,target=parts.visit??summary.viewer.targets.find(t=>t.targetId===data.id);
    body.append(dom('h3',data.title),dom('p',data.subject+' · '+data.type),dom('p',data.description));
    if(data.type==='review'){
      if(data.source)body.append(dom('p','Source · '+data.source.outlet+' · '+data.source.reference));
      body.append(button('Open review category',()=>openEntry(data.categoryId)));
    }
    const scores=metrics(data,summary);
    const rows=scores.map(([key,label,value])=>action(label,()=>change({name:'score',targetId:data.id,key,offset:0}),value,'score'));
    const receipts=action('Contribution receipts',()=>change({name:'parts',targetId:data.id,offset:0}),data.contributionCount??'','contribution');
    rows.push(receipts);
    if(data.type==='review')rows.push(action('Compare cited reviews',()=>change({name:'evidence',targetId:data.id,offset:0}),'','score'));
    appendRows(rows);
    if(data.type==='category')body.append(button('Submit a review',()=>edit(data)));
    const cost=target?target.viewCost:parts.viewCost;
    if(target?.subscribed)body.append(dom('p','Subscribed. Viewing cost covered · '+measured(target.viewCost,summary)));
    else if(target){
      const subscribe=button('Subscribe · '+measured(cost,summary),()=>submit({type:'subscribe',targetId:data.id}));
      subscribe.disabled=cost==null||BigInt(summary.viewer.available)<BigInt(cost);
      body.append(subscribe);
    }
    if(target&&cost!=null){
      if(!target.subscribed)body.append(dom('p','A super subscription also covers this view at '+measured(cost,summary)+'.'));
      body.append(contributionForm('Super subscribe','super',summary.viewer.available));
      if(target.subscribed)body.append(dom('p','Available to redirect · '+measured(summary.viewer.redirectable,summary)),
        contributionForm('Direct resources','allocate',summary.viewer.redirectable));
    }else if(!data.authoredByViewer&&cost==null)body.append(dom('p',summary.costReason||'A measured viewing cost is needed to settle a subscription.'));
    body.append(button('Back to catalog',()=>catalog()));
    board(data.title,rows);
  }
  function drawScore(){
    const metric=metrics(entry,summary).find(row=>row[0]===route.key);
    body.append(dom('h3',metric[1]),dom('p',String(metric[2])),dom('p',metric[3]));
    const rows=[action('Contribution receipts',()=>change({name:'parts',targetId:entry.id,offset:0}),'','contribution'),action('Back to '+entry.title,()=>details(entry.id))];
    appendRows(rows);board(metric[1],rows);
  }
  function drawParts(){
    body.append(dom('h3','Contributions to '+entry.title));
    const rows=parts.contributions.map(part=>action(kindLabels[part.kind]??part.kind,()=>{
      body.replaceChildren(dom('h3',kindLabels[part.kind]??part.kind),dom('p',contributionValue(part)),dom('p','Receipt '+part.receipt),
        button('Back to contributions',()=>load()));
    },contributionValue(part),'contribution'));
    if(!rows.length)body.append(dom('p','No audience contributions recorded.'));
    if(route.offset)rows.push(action('Previous receipts',()=>change({...route,offset:Math.max(0,route.offset-24)})));
    if(parts.nextOffset!=null)rows.push(action('More receipts',()=>change({...route,offset:parts.nextOffset})));
    rows.push(action('Back to '+entry.title,()=>details(entry.id)));
    appendRows(rows);board('Contributions · '+entry.title,rows);
  }
  async function drawEvidence(revision,origin){
    const review=entry;
    const page=await call({type:'evidence',categoryId:review.categoryId,subject:review.subject,
      offset:route.offset,...(route.total!=null?{limitTotal:route.total}:{})});
    if(!current(revision,origin))return;
    const rows=[...(route.previous??[]),...page.reviews];
    const report=reviewEvidenceSummary(rows,{categoryId:review.categoryId,subject:review.subject,complete:page.nextOffset==null});
    const title='Cited reviews · '+review.subject;
    body.append(dom('h3',title),dom('p',rows.length+' of '+page.total+' submissions · '+report.sourceCount+' distinct cited sources in this selection.'));
    const items=[];
    for(const key of ['timely','timeless']){
      const score=report[key],label=key==='timely'?'Timely':'Timeless';
      const result=score.mean===null?(report.complete?'Undetermined':'Incomplete selection'):Number(score.mean.toFixed(2))+' / 4';
      const basis=score.known+' known · '+score.unknown+' unknown · '+score.conflicts+' conflicting · score sum '+score.sum+'. Each distinct cited reference has equal weight.';
      const show=()=>{body.replaceChildren(dom('h3',label+' · '+result),dom('p',basis),button('Back to comparison',()=>load()));};
      items.push(action(label,show,result,'score'));
    }
    if(report.unreferenced.length)body.append(dom('p',report.unreferenced.length+' submissions have no original source reference.'));
    if(page.nextOffset!=null)items.push(action('Include the next 24 submissions',()=>change({...route,offset:page.nextOffset,total:page.total,previous:rows})));
    for(const record of page.reviews){
      items.push(action(record.source?.outlet??'Community review',()=>openEntry(record.id),record.source?.reference??'Uncited','review'));
    }
    items.push(action('Back to '+review.title,()=>details(review.id)));
    appendRows(items);board(title,items);
  }
  async function load(){
    const n=++serial,origin=getScope(),view=route;
    try{
      const packets=[{type:'summary',offset:view.name==='catalog'?view.offset:0}];
      if(view.targetId)packets.push({type:'inspect',targetId:view.targetId,offset:view.name==='parts'?view.offset:0});
      if(view.name==='history')packets.push({type:'history',offset:view.offset});
      const [snapshot,extra]=await Promise.all(packets.map(call));
      if(!current(n,origin))return;
      summary=snapshot;status.textContent=scopeLine();body.replaceChildren();
      if(view.name==='history'){
        body.append(dom('h3','Private Gauge receipt history'));
        for(const record of extra.records){
          const operation=record.payload?.event?.type??(record.payload?.incoming?'Received contribution':'Receipt');
          const row=dom('details');
          row.append(dom('summary',record.sequence+' · '+operation),dom('p','SHA-256 · '+record.hash),
            dom('p','Previous · '+(record.previous??'First receipt')));
          if(record.payload?.settlement){
            const settlement=record.payload.settlement;
            row.append(dom('p','Viewing cost '+settlement.fee+' · contribution '+settlement.contribution+' · integer units at '+settlement.decimals+' decimal places.'));
          }
          body.append(row);
        }
        if(!extra.records.length)body.append(dom('p','No receipts recorded.'));
        if(view.offset)body.append(button('Previous receipts',()=>change({...view,offset:Math.max(0,view.offset-24)})));
        if(extra.nextOffset!=null)body.append(button('More receipts',()=>change({...view,offset:extra.nextOffset})));
        body.append(button('Back to catalog',()=>catalog()));
        board('Axiom Gauge',[action('Catalog',()=>catalog())]);return;
      }
      if(!view.targetId){drawCatalog();return;}
      parts=extra;entry=parts.entry;
      if(!entry)throw Error('The submission is unavailable in this world.');
      if(view.name==='evidence')await drawEvidence(n,origin);
      else if(view.name==='score')drawScore();
      else if(view.name==='parts')drawParts();
      else{
        drawEntry();
        const commitment=dom('details');commitment.append(dom('summary','Public submission fingerprint'));
        body.append(commitment);
        commitment.ontoggle=async()=>{
          if(!commitment.open||commitment.children.length>1)return;
          try{
            const bytes=replayBytes(entry),hash=await hashReplay(bytes);
            if(!current(n,origin)||commitment.children.length!==1)return;
            const label=dom('label','Check a restored copy'),file=dom('input'),result=dom('p');
            file.type='file';label.append(file);result.setAttribute('role','status');
            file.onchange=async()=>{
              const copy=file.files?.[0];if(!copy)return;
              try{
                const matches=copy.size===bytes.byteLength && await hashReplay(await copy.arrayBuffer())===hash;
                if(current(n,origin))result.textContent=matches?'The copy matches this public submission.':'The copy differs from this public submission.';
              }catch(error){if(current(n,origin))result.textContent=error.message;}
            };
            const save=button('Save public record',()=>{
              const url=URL.createObjectURL(new Blob([bytes],{type:'application/json'})),anchor=dom('a');
              anchor.href=url;anchor.download='axiom-submission-'+hash.slice(0,16)+'.json';anchor.click();
              setTimeout(()=>URL.revokeObjectURL(url),1000);
            });
            commitment.append(dom('p','SHA-256 · '+hash),save,label,result);
          }
          catch(error){if(current(n,origin))commitment.append(dom('p',error.message));}
        };
      }
    }catch(error){
      if(current(n,origin)){status.textContent=error.message;body.replaceChildren(button('Retry',()=>load()),button('Back to catalog',()=>catalog()));}
    }
  }
  function syncScope(){
    const latest=getScope();if(latest===scope)return;
    setReturn(null);
    scope=latest;retry=null;pending=false;body.inert=false;route={name:'catalog',offset:0};
    body.replaceChildren();status.textContent='Opening the catalog…';board('Axiom Gauge',[]);
    void load();
  }
  const worldButton=button('Inspect in the courtyard',returnToWorld);root.append(worldButton);
  let returnToExhibit=null;
  const exhibitButton=button('Back to museum assessments',()=>{if(!pending)returnToExhibit?.();});
  exhibitButton.hidden=true;root.append(exhibitButton);
  function setReturn(callback){returnToExhibit=callback;exhibitButton.hidden=!callback;}
  return {
    syncScope,refresh(){if(!pending&&route.name!=='edit')return load();},
    show(id){syncScope();setReturn(null);open(root);if(id===undefined){if(!pending)return catalog();}else return actions.get(id)?.();},
    editSubmission(draft,back){
      syncScope();if(pending)return;
      setReturn(back);retry=null;open(root);edit(draft.parent,draft);
    },
    openSubmission(id,back){
      syncScope();if(pending)return;
      setReturn(back);open(root);return openEntry(id);
    }
  };
}
