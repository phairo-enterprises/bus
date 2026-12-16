import {studioId} from './max-studio.js';
import {briefBytes,cells,questions,projectBrief,readBriefReply,localDraft,
  prepareBriefFile,readBriefFile,readDraftFile} from './brief-wire.js';
import {inspectEdits,approveFork,startPreview,keyLabels} from './brief-preview.js';
import {mountBriefView} from './brief-view.js';

const key=(id,label,run)=>({id,label,run});
const omitted=n=>n+(n===1?' word omitted.':' words omitted.');

export function openBrief(io,back,browser){
  const doc=browser.document,project=studioId();
  let closed=false,generation=0,turn,response,fork,preview,view,localFile;
  // Use the same scene hold as saved-scene playback. The creator's normal
  // simulation, its recorder and the local checkpoint writer stay parked.
  if(typeof io.park!=='function')throw Error('A local scene hold is required.');
  const release=io.park();
  if(typeof release!=='function')throw Error('This World cannot be parked.');
  const valid=()=>!closed && !doc.hidden;
  const hide=event=>event.persisted?pause():close();
  function close(){
    if(closed)return;
    closed=true;
    try{preview?.close();view?.close();}
    finally{release();}
    preview=view=turn=response=fork=localFile=null;
    browser.removeEventListener('blur',pause);
    browser.removeEventListener('pagehide',hide);
    doc.removeEventListener('visibilitychange',pause);
  }
  function discard(){close();back();}
  function retire(){
    const at=++generation;
    return ()=>{if(at===generation)close();};
  }
  function show(id,title,description,keys,content){
    return io.page('-brief-'+id,title,description,keys,discard,{onClose:retire(),content});
  }
  function pause(){preview?.pause();}
  function play(){
    if(!valid()||!fork||preview)return;
    const content=doc.createElement('div');
    view=mountBriefView(browser,fork,content);
    const actions=Object.entries(keyLabels).map(([id,label])=>key(id,label,()=>preview.control(id)));
    const here=show('play','Private playtest',
      'Deliver passenger, '+fork.plan.wanted.join(' and ')+'. Forward lowers Z. Each move lasts 32 ticks.',[
      ...actions,key('pause','Pause',()=>preview.pause()),key('resume','Resume',()=>{if(valid())preview.resume();}),
      key('discard','Discard',discard)
    ],content);
    if(!here()||!valid()){close();return;}
    try{
      preview=startPreview(fork,{frame:f=>browser.requestAnimationFrame(f),cancel:id=>browser.cancelAnimationFrame(id),
        render:state=>{
          if(!here()||closed)return;
          view.draw(state);
        }});
      preview.begin();
    }catch{
      preview?.close();view.close();preview=view=fork=null;
      show('end','Preview unavailable','Discard and reopen the brief to try again.',[key('discard','Discard',discard)]);
    }
  }
  function change(edits){
    try{response=readBriefReply({turn:turn.turn,edits},turn);}
    catch{return review('That change would break a confirmed limit or make the goal impossible.');}
    review();
  }
  function chooseItem(){
    const items=response.edits.filter(row=>row[0]==='place');
    function changeItem(item){
      const [,name,blocks,cell]=item;
      const moves=cells.filter(target=>target!==cell).map(target=>key('to-'+target,'Move to '+target,()=>{
        change(response.edits.map(row=>{
          if(row===item)return ['place',name,blocks,target];
          if(row[0]==='place'&&row[3]===target)return ['place',row[1],row[2],cell];
          return row;
        }));
      }));
      if(name!=='passenger'&&name!=='tape'){
        for(const cost of [1,2,3,4])if(cost!==blocks)moves.push(key('cost-'+cost,'Cost '+cost,()=>{
          change(response.edits.map(row=>row===item?['place',name,cost,cell]:row));
        }));
      }
      show('object',name+' · '+cell+' · '+blocks+' blocks',
        'Moving to an occupied position swaps both pieces. Review the new diff before approving.',
        [...moves,key('review','Review edits',()=>review())]);
    }
    show('objects','Edit placements','Only these proposed objects are available.',[
      ...items.map(row=>key('item-'+row[1],row[1]+' · '+row[3],()=>changeItem(row))),
      key('racks','Move racks',()=>change(response.edits.map(row=>row[0]==='racks'?
        ['racks',row[1]==='near'?'far':'near']:row))),
      key('review','Review edits',()=>review())]);
  }
  function review(note=''){
    const diff=inspectEdits(turn,response);
    show('review','Review edits',[note,turn.brief,...diff.lines].filter(Boolean).join('\n'),[
      key('reject','Reject',()=>{response=null;fileReady('Rejected. No fork created.');}),
      key('show-draft','Show draft JSON',()=>io.edit('Copy draft JSON · edits here are ignored',JSON.stringify(response),
        ()=>review(),()=>review(),true,retire())),
      key('objects','Edit placements',chooseItem),
      key('mirror','Swap east and west',()=>{
        const swap={W:'E',E:'W',N:'N',NW:'NE',NE:'NW',SW:'SE',SE:'SW'};
        const edits=response.edits.map(row=>row[0]==='place'?[...row.slice(0,3),swap[row[3]]]:row);
        change(edits);
      }),
      key('approve','Approve private fork',()=>{
        if(!valid())return;
        fork=approveFork(turn,response,diff.digest);
        turn=response=localFile=null;
        show('ready','Private fork ready','The clock starts on Play. Discard removes this draft and leaves your files unchanged.',[
          key('play','Play',play),key('discard','Discard',discard)]);
      })
    ]);
  }
  function write(){
    io.edit('Describe a timed van loading game. Omit personal details and secrets.','',value=>{
      let brief;
      try{brief=projectBrief(value);}
      catch{return files('Use a short brief with at least four words, including load and van.');}
      const answers=[];
      function ask(name,next){
        const question=questions[name];
        show('question',question.text,brief.text+'\n'+omitted(brief.omitted)+' Your choices stay on this device.',[
          ...question.choices.map(([answer,label],i)=>key('answer-'+i,label,()=>{
            if(!valid())return;
            answers.push([name,answer]);next();
          })),key('cancel','Cancel',discard)
        ]);
      }
      ask('trunk',()=>ask('priority',()=>{
        loadBrief(prepareBriefFile({brief:brief.text,answers},project),omitted(brief.omitted));
      }));
    },discard,false,retire());
  }
  function fileKeys(kind,accept,retry){
    const receive=text=>{
      if(!valid())return;
      let data;
      try{data=kind==='brief'?readBriefFile(text,project):readDraftFile(text,turn);}
      catch{return retry(kind==='brief'?'Choose the original Studio brief JSON.':'Draft refused. Match this brief and use only the allowed edits.');}
      accept(data);
    };
    return [
      key('open-'+kind,'Open '+kind,()=>io.pick(receive,briefBytes)),
      key('paste-'+kind,'Paste '+kind,()=>io.edit('Paste '+kind+' JSON · 2 KiB maximum','',receive,()=>retry(),true,retire()))
    ];
  }
  function files(note=''){
    show('files','Game brief',[note,'Describe a van loading game or open a local brief. Choose 30, 45, 60 or 90 seconds. Your World stays paused. Nothing is sent.'].filter(Boolean).join('\n'),[
      key('new-brief','New brief',write),...fileKeys('brief',loadBrief,files),key('discard','Discard',discard)]);
  }
  function loadBrief({request,file},note=''){
    turn=request;localFile=file;fileReady(note);
  }
  function fileReady(note=''){
    const text=JSON.stringify(localFile)+'\n';
    const answers=Object.fromEntries(turn.answers);
    const choices=['trunk','priority'].map(name=>questions[name].choices.find(([value])=>value===answers[name])[1]);
    const active=()=>here()&&valid();
    async function save(){
      let stream;
      try{
        const handle=await browser.showSaveFilePicker({suggestedName:'MAX-brief-'+turn.turn.slice(0,8)+'.json',
          types:[{description:'MAX game brief',accept:{'application/json':['.json']}}],excludeAcceptAllOption:true});
        if(!active())return;
        if(!/\.json$/i.test(handle.name)||(await handle.getFile()).size!==0)throw Error();
        if(!active())return;
        stream=await handle.createWritable();
        if(!active())return;
        await stream.write(text);
        if(!active())return;
        await stream.close();stream=null;
        if(active())fileReady('Brief saved. Keep it with the returned draft.');
      }catch(error){
        if(active()&&error?.name!=='AbortError')fileReady('Choose a new .json file or use Show brief JSON.');
      }finally{if(stream)await stream.abort().catch(()=>{});}
    }
    function acceptDraft(data){
      if(!active())return;
      response=data;review();
    }
    function draft(){
      let data;
      try{data=localDraft(turn);}
      catch{return fileReady('Use one countdown length. Choose New brief to start over.');}
      acceptDraft(data);
    }
    const here=show('file','Local brief',[note,turn.brief,'Trunk · '+choices.join(' · ')+' · One passenger',
      'Draft locally uses fixed rules. You can also copy the brief and open its matching draft. Review the edits before you approve.'].filter(Boolean).join('\n'),[
      key('draft','Draft locally',draft),
      ...(typeof browser.showSaveFilePicker==='function'?[key('save-brief','Save brief JSON',save)]:[]),
      key('show-brief','Show brief JSON',()=>io.edit('Copy JSON to your workspace · edits here are ignored',text,
        ()=>fileReady(),()=>fileReady(),true,retire())),
      ...fileKeys('draft',acceptDraft,fileReady),key('new-brief','New brief',write),key('discard','Discard',discard)]);
  }
  try{
    browser.addEventListener('blur',pause);browser.addEventListener('pagehide',hide);
    doc.addEventListener('visibilitychange',pause);
    files();
  }catch(error){close();throw error;}
}
