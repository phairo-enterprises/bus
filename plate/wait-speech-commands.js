import {audioFileEntry,readPcm,spokenAudioEntry} from './chat-audio.js';
import {chatEntry} from './chat-entry.js';
import {roomStorageKey} from './wait-room-files.js';

const action=(id,label,run,disabled=false)=>({id,label,run,disabled});

export function openWaitSpeechCommands(ctx,back,quick=false) {
  const {world}=ctx,rooms=world.waitRooms,session=world.peerSession;
  const scope=rooms.scope(),room=rooms.state().currentId;
  const browser=ctx.browser??globalThis,place=roomStorageKey(world,'speech');
  const location=()=>rooms.available() && rooms.scope()===scope && rooms.state().currentId===room &&
    place===roomStorageKey(world,'speech');
  function requireLocation(){
    if(!location())throw Error('Speech context changed. Reopen speech options.');
  }
  const maySpeak=()=>location() && rooms.state().canSpeak!==false;
  const state=()=>session?.state();
  const here=()=>maySpeak() && (!world.live() || state()?.localSpeech);
  const activeVisit=()=>state()?.links?.find(link=>link.kind==='visit' && link.initiator);
  const canSend=visit=>visit?maySpeak() && world.live() && state()?.canSpeak && activeVisit()?.id===visit.id &&
    activeVisit()?.peer===visit.peer:here();
  function validate(visit){
    if(!canSend(visit))throw Error('Speaking permission, location, or whisper visit changed. Reopen speech options.');
  }
  // Listener grants are still issued by the live host, never by the draft.
  function audience(){
    if(!world.live())return 'device';
    const ids=rows=>(rows||[]).map(r=>r.id).sort();
    return JSON.stringify([ids(rooms.state().currentRoom?.members),ids(state()?.peers),activeVisit()?.id]);
  }
  function page(id,title,items,parent,detail={}){ctx.show({id:'wait-speech-'+id,title,items,back:parent,...detail});}
  function choose(accept,read,ready){
    const current=ctx.currentVisit(),input=browser.document.createElement('input');
    input.type='file';input.accept=accept;
    input.onchange=async()=>{
      if(!input.files?.length)return;
      try {
        const entry=await read(input.files[0]);
        if(current())ready(entry);
      }catch(error){if(current())ctx.toast(error.message);}
    };
    input.click();
  }
  function formats(visit=null,direct=false){
    if(!location())return back();
    const next=()=>formats(visit),can=canSend(visit);
    const key=kind=>place+'/'+JSON.stringify([room,visit?.id??null,visit?.peer??null,kind]);
    const read=kind=>{
      try{
        const raw=JSON.parse(browser.localStorage.getItem(key(kind))??'null');
        return raw?.kind===kind?chatEntry(raw):null;
      }catch{return null;}
    };
    function save(entry){
      requireLocation();
      const raw=JSON.stringify(entry),id=key(entry.kind);
      try{
        browser.localStorage.setItem(id,raw);
        return browser.localStorage.getItem(id)===raw;
      }catch{return false;}
    }
    function clear(entry){
      const id=key(entry.kind);
      if(browser.localStorage.getItem(id)===JSON.stringify(entry))browser.localStorage.removeItem(id);
    }
    function draft(kind,label){
      if(!location())throw Error('Speech context changed.');
      let warned=false,confirmed=read(kind);
      ctx.edit(label,confirmed?.text||'',value=>confirm({kind,text:value}),direct?back:next,null,text=>{
        if(!text.trim()){
          if(!confirmed)return;
          requireLocation();
          // An older editor must not erase a newer draft in the same room.
          try{
            clear(confirmed);
            if(browser.localStorage.getItem(key(kind))==null){confirmed=null;return;}
          }catch{}
          ctx.toast('Device draft still present. Reopen speech options to check the saved text.');
          return;
        }
        const entry=chatEntry({kind,text});
        if(entry&&save(entry))confirmed=entry;
        else if(entry&&!warned){warned=true;ctx.toast('Draft unavailable after reload. Device save failed.');}
      },{multiline:kind==='script'});
    }
    function confirm(value,resumed=false){
      const entry=chatEntry(value);
      if(!entry||!location())throw Error('Invalid speech draft or location changed.');
      const saved=resumed||save(entry),listeners=audience();
      // Reopening even the same draft requires its own confirmation.
      let current;
      const guard=run=>()=>{if(current?.())return run();};
      function verify(){
        if(!current())throw Error('Speech review ended. Review the draft again.');
        validate(visit);
        if(audience()!==listeners)throw Error('Audience changed. Review the draft again.');
      }
      const items=[action('send','Send '+entry.kind,async()=>{
        verify();
        const online=world.live();
        const sent=await world.speak(entry,Boolean(visit));
        // A late receipt still belongs to the original draft. Peer status may now belong to another room.
        const status=location()&&state()?.note;
        if(!sent)throw Error(status||'Speech could not be sent.');
        let note=online?status||'Spoken.':'Spoken on device.';
        try{clear(entry);}catch{note+=' Draft removal failed.';}
        ctx.toast(note);
        if(current())(direct?back:next)();
      },!canSend(visit))];
      if(entry.kind==='audio')items.push(action('preview','Preview audio',()=>playAudio(ctx,{name:'Draft',entry},()=>confirm(entry,saved),requireLocation)));
      if(saved)items.push(action('discard','Discard draft',()=>{requireLocation();clear(entry);next();}));
      else items.push(action('retry','Retry draft save',()=>confirm(entry)));
      const target=visit?'Whisper near '+visit.name:world.live()?'Nearby listeners · host checks current grants':'Device only';
      page('confirm','Review '+entry.kind,items.map(item=>({...item,run:guard(item.run)})),guard(next),
        {description:[saved?'Device draft':'Session only · save failed',target,entry.text].join('\n')});
      current=ctx.currentVisit();
      if(world.live())session?.reviewSpeech?.(entry,visit?.id??null,verify);
    }
    if(direct)return draft('text','Speech · up to 500 characters');
    const text=read('text'),script=read('script'),audio=read('audio');
    const items=[
      action('text',text?'Resume text':'Speak text',()=>draft('text','Speech · up to 500 characters'),!can&&!text),
      action('script',script?'Resume script':'Share script text',()=>draft('script','Script · up to 12,000 characters'),!can&&!script),
      action('script-file','Choose script file',()=>choose('.txt,.js,.mjs,.json,text/plain',async file=>{
        if(file.size>48000)throw Error('Script exceeds the 12,000 character limit.');
        const entry=chatEntry({kind:'script',text:await file.text()});
        if(!entry)throw Error('Choose a script of 1–12,000 characters.');
        return entry;
      },confirm),!can),
      action('audio-file','Choose audio file',()=>choose('audio/*',audioFileEntry,confirm),!can),
      action('record','Record spoken words',()=>recordWords(ctx,entry=>{validate(visit);confirm(entry);},next),!can||
        !browser.navigator?.mediaDevices?.getUserMedia || !globalThis.MediaRecorder || !(globalThis.AudioContext||globalThis.webkitAudioContext)),
      action('heard','Heard entries',()=>history(0,next))
    ];
    for(const entry of [text,script,audio])if(entry)items.push(action('review-'+entry.kind,'Review '+entry.kind+' draft',()=>confirm(entry,true)));
    if(!visit)items.push(action('visits','Whisper visits',()=>visits(),!world.live()||!state()?.spatial));
    let description=visit?'Speech at '+visit.name+' · audible to nearby listeners':rooms.state().currentRoom?.name||'Courtyard';
    if(!maySpeak())description+=' · Speaking permission required.';
    page('formats',visit?'Whisper at '+visit.name:'Speech options',items,visit?visits:back,{description});
  }
  function visits(offset=0){
    if(!location())return back();
    const peerState=state(),links=peerState?.links||[];
    const peerAction=(op,id,kind)=>async()=>{
      if(!location())throw Error('Room changed. Reopen whisper visits.');
      await session.action(op,id,kind);
      if(state()?.note)ctx.toast(state().note);
      visits();
    };
    const choices=[];
    if(!links.length)for(const peer of peerState?.peers||[]){
      if(peer.kinds.includes('whisper'))choices.push(action('invite-'+peer.id,'Invite '+peer.name,peerAction('invite',peer.id,'whisper'),!maySpeak()));
    }
    for(const link of links.filter(link=>link.kind==='visit')){
      if(!link.initiator && link.phase==='invited')choices.push(action('accept-'+link.id,'Accept '+link.name,peerAction('accept',link.id)));
      if(link.initiator)choices.push(action('speak-'+link.id,'Speak at '+link.name,()=>formats(link),!canSend(link)));
      choices.push(action('end-'+link.id,'End visit · '+link.name,peerAction('close',link.id)));
    }
    const items=choices.slice(offset,offset+8);
    if(offset)items.push(action('prev','Previous',()=>visits(offset-8)));
    if(choices.length>offset+8)items.push(action('next','Next',()=>visits(offset+8)));
    items.push(action('refresh','Refresh visits',()=>visits()));
    page('visits','Whisper visits',items,()=>formats(),{description:links.filter(link=>link.kind==='visit').map(link=>link.name+' · '+link.phase).join(' · ')||
      (choices.length?'Choose a nearby participant.':'No eligible whisper visits.')});
  }
  function history(offset,parent){
    if(!location())return back();
    const entries=world.chatLog().slice().reverse();
    const inspect=item=>{
      if(!location())return back();
      const source=world.chatLog().find(row=>row.id===item.id);
      if(!source)throw Error('Entry is no longer in the location history.');
      const entry=source.entry,returnToList=()=>history(offset,parent);
      if(entry.kind==='audio')return playAudio(ctx,source,returnToList);
      const text=document.createElement(entry.kind==='script'?'pre':'p');
      text.textContent=entry.text;
      page('entry',source.name,[],returnToList,{content:text});
    };
    const items=entries.slice(offset,offset+8).map(item=>action('entry-'+item.id,item.name+' · '+item.entry.kind,()=>inspect(item)));
    if(offset)items.push(action('prev','Previous',()=>history(offset-8,parent)));
    if(entries.length>offset+8)items.push(action('next','Older entries',()=>history(offset+8,parent)));
    items.push(action('refresh','Refresh entries',()=>history(0,parent)));
    page('history','Heard entries',items,parent,{description:entries.length?'Select an entry.':'No entries heard here.'});
  }
  formats(null,quick);
}

async function recordWords(ctx,ready,back){
  const engine=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
  let stream,recorder,timer,closed=false;
  const chunks=[];
  const stopTracks=()=>stream?.getTracks().forEach(track=>track.stop());
  const stop=()=>{if(recorder?.state==='recording')recorder.stop();stopTracks();};
  ctx.show({id:'wait-speech-record',title:'Record spoken words',description:'Record up to 15 seconds, then enter the transcript.',
    items:[action('stop','Finish recording',()=>recorder?stop():back())],back,onClose(){
      closed=true;clearTimeout(timer);stop();
      if(engine.state!=='closed')engine.close().catch(()=>{});
    }});
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}});
    if(closed){stopTracks();return;}
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    recorder.onerror=()=>{if(!closed){ctx.toast('Recording failed.');back();}};
    recorder.onstop=async()=>{
      clearTimeout(timer);stopTracks();
      if(closed)return;
      try{
        const samples=await readPcm(new Blob(chunks,{type:recorder.mimeType}),engine);
        if(!closed)ctx.edit('Recording transcript · up to 500 characters','',transcript=>
          ready(spokenAudioEntry(samples,transcript,navigator.language)),back);
      }catch(error){if(!closed){ctx.toast(error.message);back();}}
    };
    recorder.start();
    timer=setTimeout(stop,15000);
  }catch(error){if(!closed){ctx.toast(error.message||'Microphone unavailable.');back();}}
}

function playAudio(ctx,item,back,check,offset=0){
  check?.();
  const entry=item.entry,player=new Audio();
  const clips=entry.words||[{text:entry.text,data:entry.data}];
  const items=clips.slice(offset,offset+8).map((clip,index)=>action('play-'+(offset+index),'Play '+clip.text,async()=>{
    check?.();
    player.pause();
    player.src='data:'+(entry.words?'audio/wav':entry.mime)+';base64,'+clip.data;
    await player.play();
  }));
  items.push(action('stop','Stop playback',()=>player.pause()));
  if(offset)items.push(action('prev','Previous words',()=>playAudio(ctx,item,back,check,offset-8)));
  if(clips.length>offset+8)items.push(action('next','More words',()=>playAudio(ctx,item,back,check,offset+8)));
  ctx.show({id:'wait-speech-audio',title:item.name+' · audio',items,description:entry.text,back,onClose(){player.pause();player.removeAttribute('src');}});
}
