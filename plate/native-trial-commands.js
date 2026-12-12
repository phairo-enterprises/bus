import {selectedScene} from '../world/scene-snapshots.js';
import {inspectNativeReplay} from './native-replay-analysis.js';
import {compareNativeVariants,nativeTrialReference,nativeVariant,readNativeTrials} from './native-movement-trials.js';
import {replayDigest} from './replay-digest.js';
import {privateWorkStore} from './private-work-store.js';

const button=(id,label,run,disabled=false)=>({id,label,run,disabled});
const variantPrefix='wf.movement-variant.v1/';
const session=new WeakMap();
const keys=(store,prefix)=>Array.from({length:store.length},(_,i)=>store.key(i)).filter(k=>k?.startsWith(prefix));

function programs(ctx,store){
  const choices=new Map(),unavailable=[];
  function add(value){
    const {component}=nativeVariant(value);
    const {name,preset,revision,definition}=component;
    const id=revision?revision.id+'@'+revision.revision:preset??definition;
    const suffix=revision?' · r'+revision.revision+' · '+revision.id.slice(-8):preset?' · built-in':' · '+definition.slice(0,8);
    choices.set(id,{name:name+suffix,value:!revision && preset?preset:structuredClone(value)});
  }
  for(const name of ['runner','spring','teleport','gravy'])add(name);
  for(const row of ctx.movementLibrary?.list()??[]){
    try{add(row.format?row:row.source);}catch(error){unavailable.push(error.message);}
  }
  // The older library lists only preset and file keys. Read PB-01 variants
  // without installing, migrating, equipping or overwriting either source.
  if(store && !ctx.movementLibrary?.variants){
    try{
      for(const key of keys(store,variantPrefix)){
        try{
          const row=JSON.parse(store.getItem(key));
          if(row?.format!=='max-movement-variant' || variantPrefix+encodeURIComponent(row.id)!==key)
            throw Error('Movement variant identity changed.');
          add(row);
        }catch(error){unavailable.push(error.message);}
      }
    }catch{unavailable.push('Device movement variants unavailable.');}
  }
  return {list:[...choices.values()],notice:unavailable[0]};
}

export function openNativeTrials(ctx,scene,back,file=selectedScene()){
  const report=inspectNativeReplay(scene),reference=nativeTrialReference(scene);
  const prefix='wf.native-movement-trials.v1/'+reference+'/';
  const current=()=>selectedScene()===file;
  let store,archive=ctx.nativeTrialArchive;
  try{store=ctx.nativeTrialStorage??globalThis.localStorage;}catch{}
  try{if(!archive && globalThis.indexedDB)archive=privateWorkStore(globalThis);}catch{}
  let index=0,end=report.intervals[0]?.last;
  const {list,notice}=programs(ctx,store),chosen=new Set();
  const retained=session.get(file);
  let result=retained?.reference===reference?retained:null;
  function page(id,title,description,items,goBack){
    if(!current())return;
    let here=()=>true;
    const guard=run=>()=>{if(current() && here())return run();};
    ctx.show({id:'dev-native-'+id,title,description,back:guard(goBack),
      items:items.map(item=>({...item,run:guard(item.run)}))});
    here=ctx.currentVisit();
  }
  function edit(label,initial,min,max,accept,cancel){
    let here=()=>true;
    ctx.edit(label,String(initial),value=>{
      if(!current() || !here())return;
      const n=Number(value);
      if(!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n<min || n>max)
        throw Error('Choose a tick from '+min+' to '+max+'.');
      accept(n);
    },()=>{if(current() && here())cancel();});
    here=ctx.currentVisit();
  }
  function remember(run){
    result=run;
    session.set(file,run);
    inspect();
  }
  function choose(offset=0){
    const interval=report.intervals[index];
    const items=list.slice(offset,offset+6).map(({name},i)=>{
      const n=offset+i;
      return button('variant-'+n,(chosen.has(n)?'Selected · ':'')+name,()=>{
        if(!chosen.delete(n)){
          if(chosen.size===8)throw Error('Compare up to eight variants at once.');
          chosen.add(n);
        }
        choose(offset);
      });
    });
    if(offset)items.push(button('previous-list','Previous variants',()=>choose(offset-6)));
    if(offset+6<list.length)items.push(button('next-list','More variants',()=>choose(offset+6)));
    items.push(button('run','Compare '+chosen.size+' with original',()=>{
      const variants=[...chosen].map(n=>list[n].value);
      remember(compareNativeVariants(scene,variants,{first:interval.first,last:end}));
    },!chosen.size),button('back','Back to intervals',menu));
    page('programs','Choose movement variants','Same seed and inputs · ticks '+interval.first+'–'+end+
      (notice?' · '+notice:''),items,menu);
  }
  // A long comparison shares the localStorage quota with player progress.
  // Keep the small index and full recording in one private transaction.
  const category='native-movement-trials';
  const intervalKey=run=>prefix+run.first+'-'+run.last+'-';
  const retentionError=()=>Error('Device retention could not be confirmed. The comparison is still open.');
  function visit(){
    const here=ctx.currentVisit();
    return ()=>current() && here();
  }
  function save(run,done){
    const text=JSON.stringify(run),key=intervalKey(run)+replayDigest(text);
    if(archive){
      const active=visit();
      return (async()=>{
        try{
          const prior=await archive.get(key);
          if(!active())return;
          if(prior===undefined){
            try{await archive.add({key,category,group:reference},text,active);}
            catch(error){if(!active() || await archive.get(key)!==text)throw error;}
          }
          const [stored,{entry}]=await Promise.all([archive.get(key),archive.describe(key)]);
          if(stored!==text || entry?.category!==category || entry.group!==reference)throw retentionError();
        }catch{if(active())throw retentionError();return;}
        if(active())done();
      })();
    }
    try{
      const prior=store.getItem(key);
      if(prior===null)store.setItem(key,text);
      if(store.getItem(key)!==text)throw retentionError();
    }catch{throw retentionError();}
    done();
  }
  function library(offset=0){
    const active=visit();
    function show(rows=[]){
      if(!active())return;
      const saved=new Set(rows.map(row=>row.key).filter(key=>typeof key==='string' && key.startsWith(prefix)));
      let legacy=[];
      try{if(store)legacy=keys(store,prefix);}catch{if(!archive)throw Error('Device trial storage unavailable.');}
      const entries=[...new Set([...saved,...legacy])].sort();
      const items=entries.slice(offset,offset+8).map((key,i)=>button('kept-'+(offset+i),
        'Ticks '+key.slice(prefix.length,-65)+' · '+key.slice(-8),()=>{
          const open=visit();
          function restore(text){
            if(!open())return;
            const digest=typeof text==='string' && replayDigest(text);
            if(!digest || !key.endsWith('-'+digest))throw Error('Missing or changed movement trial.');
            const run=readNativeTrials(scene,text);
            if(key!==intervalKey(run)+digest)throw Error('Movement trial interval changed.');
            remember(run);
          }
          if(saved.has(key))return archive.get(key).then(restore,error=>{if(open())throw error;});
          restore(store.getItem(key));
        }));
      if(offset)items.push(button('previous-list','Previous comparisons',()=>library(offset-8)));
      if(offset+8<entries.length)items.push(button('next-list','More comparisons',()=>library(offset+8)));
      items.push(button('back','Back to intervals',menu));
      page('kept','Retained movement trials',entries.length?'For this recording':'No retained trials for this recording.',items,menu);
    }
    if(archive)return archive.list(category,reference).then(show,error=>{if(active())throw error;});
    show();
  }
  function inspect(i=0,tick=result.first,note=''){
    const run=result,index=tick-run.first,trial=run.trials[i],action=run.actions[index];
    const summarize=path=>{
      const events=path.events.filter(e=>e.tick===tick).map(e=>e.kind);
      return path.trajectory[index].slice(1).join(', ')+(events.length?' · '+events.join(', '):'');
    };
    const next=trial.events.find(event=>event.tick>tick)??trial.events[0];
    const seek=at=>inspect(i,at);
    page('trajectory','Counterfactual · '+trial.component.name+' · tick '+tick,
      [note,'Fixed units · '+run.columns.slice(1).join(', '),'Historical · '+summarize(run.original),
       'Trial · '+summarize(trial),'Admitted · '+(action.buttons.join(', ')||'no buttons')+' · stick '+action.stick.join(', '),
       'Component '+trial.component.definition.slice(0,12)+' · collision '+action.collision.slice(0,12)].filter(Boolean).join(' · '),[
        button('previous','Previous tick',()=>seek(tick-1),tick===run.first),
        button('next','Next tick',()=>seek(tick+1),tick===run.last),
        button('seek','Go to tick',()=>edit('Trial tick',tick,run.first,run.last,seek,()=>seek(tick))),
        button('event',next?'Next '+next.kind+' · '+next.tick:'No trial contacts or landings',()=>seek(next.tick),!next),
        button('variant','Next trial · '+(i+1)+' of '+run.trials.length,()=>inspect((i+1)%run.trials.length,tick),run.trials.length===1),
        button('retain','Keep comparison on this device',()=>save(run,()=>inspect(i,tick,'Retained on this device.')),!store&&!archive),
        button('back','Back to intervals',menu)
      ],menu);
  }
  function menu(){
    const interval=report.intervals[index],items=[];
    if(interval)items.push(
      button('choose','Choose movement variants',()=>choose()),
      button('end','Set last tick',()=>edit('Last verified trial tick',end,interval.first,interval.last,value=>{end=value;menu();},menu)),
      button('interval','Next verified interval',()=>{
        index=(index+1)%report.intervals.length;end=report.intervals[index].last;menu();
      },report.intervals.length<2));
    if(result)items.push(button('latest','Reopen last comparison',()=>inspect()));
    items.push(button('kept','Open retained comparisons',()=>library(),!store&&!archive),
      button('back','Back to Saved work',back));
    const detail=interval?'Verified seed '+interval.first+' · through '+end+' of '+interval.last:
      report.frame(report.first).dependency??'No verified interval.';
    page('trials','Movement trials',detail+' · Independent of the controlled body.',items,back);
  }
  menu();
}
