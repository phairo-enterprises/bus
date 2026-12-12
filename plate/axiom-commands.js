import {gaugeNotebook} from './axiom-notebook.js';
import {extendComparison,freezeComparison} from './axiom-comparison.js';
import {hashReplay,replayBytes} from '../axiom-gauge/custody.mjs';
import {kindLabels,measured,metrics} from './axiom-metrics.js';

const key=(id,label,run)=>({id,label,run});
const rating=n=>n==null?'Unknown':n+' / 4';
const listings=summary=>[...summary.categories,...summary.reviews];
function pages(offset,next,open){
  const items=[];
  if(offset)items.push(key('previous','Previous page',()=>open(Math.max(0,offset-24))));
  if(next!=null)items.push(key('next','Next page',()=>open(next)));
  return items;
}
function balance(info){
  return (info.scope==='shared'?'Shared World':info.persistent?'Device practice':'Device practice · session only')+
    ' · '+measured(info.viewer.available,info)+' available';
}

// Only public catalog data goes to the courtyard, never a private history page or an editor.
export function createAxiomCommands({begin,call,getHost,getScope,setBoard,returnToWorld,reviewableGames,browser=window}){
  let scope,revision=0,stations=new Map(),writing=null;
  function display(summary,offset){
    const items=listings(summary).map(row=>({id:'open-'+row.id,label:row.title,kind:row.type,
      value:row.subject+' · '+row.supporters+' subscribers',target:row.id}));
    if(offset)items.push({id:'previous',label:'Previous page',kind:'category',offset:Math.max(0,offset-24)});
    if(summary.nextOffset!=null)items.push({id:'next',label:'Next page',kind:'category',offset:summary.nextOffset});
    items.push({id:'new',label:'Submit a category',kind:'category'});
    stations=new Map(items.map(item=>[item.id,item]));
    setBoard({title:'Axiom Gauge',items});
  }
  async function refresh(){
    const n=++revision,origin=getScope();
    try{
      const summary=await call({type:'summary'});
      if(n===revision&&origin===getScope())display(summary,0);
    }catch{ /* The interactive catalog supplies the retry operation. */ }
  }
  function syncScope(){
    const next=getScope();
    if(scope===next)return;
    scope=next;stations.clear();setBoard({title:'Axiom Gauge',items:[]});
    void refresh();
  }
  function start(back){
    syncScope();
    const origin=scope,ctx=begin(),exit=back??ctx.back;
    let currentPage=0;
    const home=()=>catalog(currentPage);
    const changed=()=>origin!==getScope();
    const book=gaugeNotebook(browser,call,getHost,()=>!changed());
    function invalid(){
      ctx.show({id:'gauge-changed',title:'Axiom Gauge',description:'World changed. Reopen the catalog to continue.',
        items:[key('reopen','Reopen catalog',()=>start().home())]});
    }
    function show(id,title,lines,items,goBack=home){
      if(changed())return invalid();
      let active=true;
      const guard=fn=>(...args)=>active&&(changed()?invalid():fn(...args));
      ctx.show({id:'gauge-'+id,title,description:lines.filter(v=>v!=null&&v!=='').join('\n'),
        items:items.map(item=>({...item,run:guard(item.run)})),back:guard(goBack),onClose(){active=false;}});
    }
    async function request(task,done,goBack=home){
      if(changed())return invalid();
      const here=ctx.currentVisit();
      let value;
      try{value=await task();}
      catch(error){
        if(here())show('error','Axiom Gauge',[error.message],[
          key('retry','Retry',()=>request(task,done,goBack)),key('return','Return',goBack)
        ],goBack);
        return;
      }
      if(here())return changed()?invalid():done(value);
    }
    function record(packet,goBack,after,check,id=crypto.randomUUID()){
      const action={...packet,id};
      const send=async()=>{
        if(writing===origin)throw Error('A Gauge action is already pending.');
        writing=origin;
        try{
          const current=ctx.currentVisit();
          if(check)await check();
          if(!current())return;
          if(changed())throw Error('World changed before submission.');
          const reply=await call(action);
          if(!changed())void refresh();
          return reply;
        }finally{if(writing===origin)writing=null;}
      };
      return request(send,after,goBack);
    }
    function catalog(offset=0){
      const n=++revision;
      return request(()=>call({type:'summary',offset}),data=>{
        currentPage=offset;
        if(revision===n)display(data,offset);
        const rows=listings(data);
        const items=rows.map((row,i)=>key('entry-'+i,row.title+' · '+row.subject+' · '+row.supporters+' subscribers',
          ()=>open(row.id,home,row.authoredByViewer||data.viewer.targets.some(v=>v.targetId===row.id&&v.viewCost!=null))));
        items.push(...pages(offset,data.nextOffset,catalog),key('category','Submit a category',()=>edit({},home)),
          key('drafts','Resume a draft',()=>notebook('draft')),
          key('comparisons','Saved comparisons',()=>notebook('comparison')),key('history','Private receipt history',()=>history()),key('world','Inspect in the courtyard',returnToWorld));
        show('catalog','Axiom Gauge',[balance(data),'Opening a submission records a free view. Contributions require confirmation.',
          !rows.length?'No submissions on the current page.':''],items,exit);
      },exit);
    }
    function open(targetId,goBack=home,visited=false){
      const read=()=>entry(targetId,goBack);
      return visited?read():record({type:'view',targetId},goBack,read);
    }
    function entry(targetId,goBack=home){
      const again=()=>entry(targetId,goBack);
      return request(()=>Promise.all([call({type:'summary'}),call({type:'inspect',targetId})]),([data,detail])=>{
        const {entry:row,visit}=detail,items=[],lines=[balance(data),row.type+' · '+row.subject,row.description];
        if(row.type==='review'){
          if(row.source)lines.push(row.source.outlet+' · '+row.source.reference);
          items.push(key('parent','Open review category',()=>open(row.categoryId,again)),
            key('compare','Compare cited reviews',()=>compare({...row,scope:detail.scope},again)));
        }else items.push(key('review','Submit a review',()=>edit({parent:row},again)));
        for(const [id,label,value,detail] of metrics(row,data)){
          items.push(key('metric-'+id,label+' · '+value,()=>show('metric',label,[String(value),detail],[
            key('parts','Contribution receipts',()=>parts(row,again))],again)));
        }
        items.push(key('parts','Contribution receipts',()=>parts(row,again)),key('record','Public submission fingerprint',()=>fingerprint(row,again)));
        if(visit&&!row.authoredByViewer){
          const available=BigInt(data.viewer.available),fee=visit.subscribed?0:visit.viewCost;
          const direct=BigInt(data.viewer.redirectable);
          lines.push(visit.subscribed?'Subscribed · '+measured(visit.viewCost,data)+' covered':
            fee==null?data.costReason||'Viewing cost unknown.':'Viewing cost · '+measured(fee,data));
          function confirm(type,label,amount){
            const total=BigInt(fee)+BigInt(amount??0);
            if(total>available||type==='allocate'&&BigInt(amount)>direct)throw Error('Amount exceeds the available balance.');
            const packet={type,targetId,...(amount?{amount}:{})};
            show('confirm',label,[row.title,balance(data),'View fee · '+measured(fee,data),
              'Contribution · '+measured(amount??0,data),'Total · '+measured(total,data)],[
              key('confirm','Confirm '+label,()=>record(packet,again,again)),key('cancel','Cancel',again)
            ],again);
          }
          function amountKey(type,label){
            return key(type,label,()=>ctx.edit(label+' · whole '+(data.decimals?'smallest units':data.unit),'',value=>{
              if(!/^[1-9][0-9]*$/.test(value)||!Number.isSafeInteger(Number(value)))throw Error('Enter a positive safe whole number.');
              confirm(type,label,Number(value));
            },again));
          }
          if(fee!=null&&available>=BigInt(fee)){
            if(!visit.subscribed)items.push(key('subscribe','Subscribe · '+measured(fee,data),()=>confirm('subscribe','Subscribe')));
            if(available>BigInt(fee))items.push(amountKey('super','Super subscribe'));
            if(visit.subscribed&&direct>0n){
              lines.push('Available to redirect · '+measured(direct,data));
              items.push(amountKey('allocate','Direct resources'));
            }
          }
        }
        items.push(key('catalog','Back to catalog',home));
        show('entry',row.title,lines,items,goBack);
      },goBack);
    }
    function parts(row,back,offset=0){
      return request(()=>call({type:'inspect',targetId:row.id,offset}),page=>{
        const items=page.contributions.map((part,i)=>{
          const label=kindLabels[part.kind]??part.kind;
          const amount=['view','subscriber'].includes(part.kind)?String(part.amount):measured(part.amount,page);
          return key('part-'+i,label+' · '+amount,()=>show('part',label,[row.title,amount,'Receipt · '+part.receipt],[],
            ()=>parts(row,back,offset)));
        });
        show('parts','Contribution receipts',[row.title,items.length?'':'No audience contributions.'],
          items.concat(pages(offset,page.nextOffset,n=>parts(row,back,n))),back);
      },back);
    }
    function history(offset=0){
      return request(()=>call({type:'history',offset}),page=>{
        const items=page.records.map(({sequence,hash,previous,payload},i)=>{
          const {event,settlement}=payload;
          const label=sequence+' · '+(event?.type??(payload.incoming?'Received contribution':'Receipt'));
          return key('receipt-'+i,label,()=>show('receipt',label,[event?.id,settlement?.targetId,
            'SHA-256 · '+hash,'Previous · '+(previous??'First receipt'),settlement?
              'Fee '+settlement.fee+' · contribution '+settlement.contribution+' · integer units at '+settlement.decimals+' decimal places':''
          ],[],()=>history(offset)));
        });
        show('history','Private Gauge receipts',[items.length?'Select a receipt.':'No receipts recorded.'],
          items.concat(pages(offset,page.nextOffset,history)));
      });
    }
    function fingerprint(row,back){
      const bytes=replayBytes(row);
      return request(()=>hashReplay(bytes),hash=>{
        const draw=note=>show('fingerprint','Public submission fingerprint',[row.title,'SHA-256 · '+hash,note],[
          key('save','Save public record',()=>{
            const a=browser.document.createElement('a'),url=browser.URL.createObjectURL(new Blob([bytes],{type:'application/json'}));
            a.href=url;a.download='axiom-submission-'+hash.slice(0,16)+'.json';
            try{a.click();}finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);}
          }),
          key('check','Check a restored copy',()=>{
            const picker=browser.document.createElement('input'),here=ctx.currentVisit();
            picker.type='file';
            picker.onchange=async()=>{
              const file=picker.files?.[0];if(!file||!here())return;
              try{
                const ok=file.size===bytes.byteLength&&await hashReplay(await file.arrayBuffer())===hash;
                if(here())draw(ok?'Exact match.':'Different public record.');
              }catch(error){if(here())draw(error.message);}
            };
            picker.click();
          })],back);
        draw();
      },back);
    }
    function notebook(kind){
      const again=()=>notebook(kind);
      return request(()=>book.list(kind),rows=>{
        const items=rows.map((meta,i)=>key('saved-'+i,meta.title+' · '+new Date(meta.at).toLocaleString(),()=>
          request(()=>book.read(meta),saved=>kind==='draft'?edit(saved.body,again,saved):comparison(saved.body,again,0,saved),again)));
        show(kind+'s',kind==='draft'?'Unpublished Gauge drafts':'Saved comparisons',[
          rows.length?'Select a saved version.':kind==='draft'?'No saved drafts.':'No saved comparisons.'],items);
      });
    }
    function edit(seed={},back=home,saved=null){
      const review=!!seed.parent;
      const parent=review?{id:seed.parent.id,title:seed.parent.title,subject:seed.parent.subject}:null;
      const form={parent,subject:seed.subject??(review?'':'Video games'),title:seed.title??'',description:seed.description??'',
        timely:seed.timely??null,timeless:seed.timeless??null,outlet:seed.outlet??'',reference:seed.reference??''};
      const same=()=>saved&&JSON.stringify(form)===JSON.stringify(saved.body);
      function save(){
        return request(()=>book.save('draft',form.title.trim()||parent?.title||'Untitled category',form,ctx.currentVisit()),result=>{
          saved=result;draw();
        },draw);
      }
      const fields=[['subject',review?'Work being reviewed':'Comparison subject'],['title',review?'Review title':'Category name'],
        ['description',review?'Review and evidence':'Category definition']];
      if(review)fields.push(['outlet','Source or outlet'],['reference','Original review reference']);
      const publish=()=>{
        const {subject,title,description,outlet,reference,timely,timeless}=form;
        const packet={type:review?'review':'category',subject,title,description};
        if(review){
          Object.assign(packet,{categoryId:parent.id,timely,timeless});
          if(outlet.trim()||reference.trim())packet.source={outlet,reference};
        }
        const version=same()?saved:null;
        return record(packet,draw,async result=>{
          // Keep the original request UUID for an exact retry after a lost reply.
          const here=ctx.currentVisit();
          if(version){
            try{await book.remove(version,here);}
            catch{if(here())ctx.toast?.('Publication recorded. Draft cleanup pending.');}
          }
          if(here())return entry(result.receipt,back);
        },async()=>{
          if(saved)await book.check(saved);
          if(!review)return;
          // Catalog reads never create a view, including for a museum-selected parent.
          let offset=0;
          do{
            const page=await call({type:'summary',offset});
            if(changed())throw Error('World changed.');
            const match=page.categories.find(row=>row.id===parent.id);
            if(match&&match.title===parent.title&&match.subject===parent.subject)return;
            if(page.nextOffset!=null&&(!Number.isSafeInteger(page.nextOffset)||page.nextOffset<=offset))throw Error('Invalid catalog offset.');
            offset=page.nextOffset;
          }while(offset!=null);
          throw Error('Review category unavailable or changed. Draft preserved.');
        },version?.id);
      };
      function draw(){
        const items=fields.map(([id,label])=>key(id,label,()=>ctx.edit(label,form[id],value=>{form[id]=value;draw();},draw)));
        const lines=fields.map(([id,label])=>label+' · '+(form[id]||'—'));
        if(review){
          lines.unshift('Category · '+parent.title);
          const games=reviewableGames?.()??[];
          if(games.length)items.push(key('games','Published games',()=>show('games','Published games',[],games.map((game,i)=>
            key('game-'+i,game.title,()=>{form.subject='museum:game/'+game.id;draw();})),draw)));
          for(const [id,label] of [['timely','Timely'],['timeless','Timeless']]){
            lines.push(label+' · '+rating(form[id]));
            items.push(key(id,label,()=>show('rating',label,['Current rating · '+rating(form[id])],[null,0,1,2,3,4].map(value=>
              key('score-'+(value??'unknown'),rating(value),()=>{form[id]=value;draw();})),draw)));
          }
        }
        lines.unshift(same()?'Saved on device · '+new Date(saved.at).toLocaleString():'Unpublished · unsaved edits');
        if(!same())items.push(key('save','Save draft on device',save));
        if(saved)items.push(key('remove','Remove saved version',()=>show('remove','Remove saved version?',[saved.title,
          'No published submission will change.'],[key('delete','Remove version',()=>request(()=>
            book.remove(saved,ctx.currentVisit()),()=>{saved=null;draw();},draw)),key('cancel','Cancel',draw)],draw)));
        items.push(key('publish',review?'Publish review':'Publish category',publish));
        show('edit',review?'Review in '+parent.title:'Submit a category',lines,items,back);
      }
      draw();
    }
    function compare(row,back,previous){
      const {categoryId,subject}=row,offset=previous?.rows.length??0;
      return request(async()=>{
        const page=await call({type:'evidence',categoryId,subject,offset,...(previous?{limitTotal:previous.total}:{})});
        return extendComparison(previous,row,page);
      },data=>comparison(data,back,offset),previous?()=>comparison(previous,back,Math.max(0,offset-24)):back);
    }
    function comparison(data,back,offset=0,saved=null){
      const snapshot=saved?data:freezeComparison(data);
      const {categoryId,subject,origin,total,loaded,report}=snapshot;
      const selected=snapshot.rows.length,rows=data.rows,skip=new Set(data.excluded);
      const draw=()=>comparison(data,back,offset,saved);
      const lines=[saved?'Saved on device · '+new Date(saved.at).toLocaleString():'Live evidence selection',
        selected+' of '+total+' reviews · '+(report.complete?'complete':'partial')+' · '+loaded+' loaded',
        report.sourceCount+' distinct sources · '+report.unreferenced.length+' uncited'];
      for(const [id,label] of [['timely','Timely'],['timeless','Timeless']]){
        const score=report[id];
        lines.push(label+' · '+(score.mean==null?'Undetermined':rating(Number(score.mean.toFixed(2))))+
          ' · '+score.known+' known · '+score.unknown+' unknown · '+score.conflicts+' conflicts · sum '+score.sum);
      }
      const items=rows.slice(offset,offset+24).map((review,i)=>{
        const included=!skip.has(review.id),source=review.source;
        const label=(included?'':'Excluded · ')+(source?.outlet??'Uncited review')+' · '+review.id.slice(0,8);
        return key('citation-'+i,label,()=>{
          const group=source?report.inputs.find(input=>input.reference===source.reference):null;
          const actions=[key('open','Open live review',()=>open(review.id,draw))];
          if(!saved)actions.unshift(key('toggle',included?'Exclude review':'Include review',()=>{
            if(included)skip.add(review.id);else skip.delete(review.id);
            comparison({...data,excluded:[...skip]},back,offset);
          }));
          show('citation','Citation',[review.id,source?.outlet,source?.reference,
            'Timely · '+rating(review.timely),'Timeless · '+rating(review.timeless),
            ...(group?['Selected reviews citing the same source',...group.records.map(record=>
              record.id+' · '+record.outlet+' · '+rating(record.timely)+' · '+rating(record.timeless))]:[])
          ],actions,draw);
        });
      });
      items.push(...pages(offset,offset+24<rows.length?offset+24:null,n=>comparison(data,back,n,saved)));
      if(!saved&&loaded<total&&offset+24>=rows.length)
        items.unshift(key('next','Include next page',()=>compare({id:origin,categoryId,subject,scope:data.scope},back,data)));
      if(!saved&&selected)items.push(key('save','Save comparison',()=>request(()=>
        book.save('comparison',subject+' · '+selected+'/'+total,snapshot,ctx.currentVisit()),
        value=>comparison(value.body,draw,0,value),draw)));
      items.push(key('scope','Review group',()=>show('group','Review group',[subject,'Category · '+categoryId,'Opened from · '+origin],[],draw)));
      show('compare','Cited reviews · '+subject,lines,items,back);
    }
    return {home,catalog,open,edit};
  }
  return {syncScope,refresh,
    show(id){
      syncScope();
      const station=stations.get(id),ui=start();
      if(station?.target)return ui.open(station.target);
      if(station?.id==='new')return ui.edit();
      return ui.catalog(station?.offset??0);
    },
    editSubmission(seed,back){return start(back).edit(seed,back);},
    openSubmission(id,back){return start(back).open(id,back);}
  };
}
