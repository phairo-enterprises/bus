import {audioFileEntry,readPcm,spokenAudioEntry} from './chat-audio.js';
import {chatEntry} from './chat-entry.js';

const action=(id,label,run,disabled=false)=>({id,label,run,disabled});

export function openWaitSpeechCommands(ctx,back) {
  const {world}=ctx,rooms=world.waitRooms,session=world.peerSession;
  const scope=rooms.scope(),room=rooms.state().currentId;
  const location=()=>rooms.available() && rooms.scope()===scope && rooms.state().currentId===room;
  const maySpeak=()=>location() && rooms.state().canSpeak!==false;
  const state=()=>session?.state();
  const here=()=>maySpeak() && (!world.live() || state()?.localSpeech);
  const activeVisit=()=>state()?.links.find(link=>link.kind==='visit' && link.initiator);
  const canSend=visit=>visit?maySpeak() && world.live() && state()?.canSpeak && activeVisit()?.id===visit.id:here();
  function validate(visit){
    if(!canSend(visit))throw Error('Speaking permission, location, or whisper visit changed. Reopen speech options.');
  }
  async function send(entry,visit,done){
    validate(visit);
    const normalized=chatEntry(entry);
    if(!normalized)throw Error('The speech entry exceeds the supported size or format.');
    if(!await world.speak(normalized,Boolean(visit)))throw Error(state()?.note||'Speech could not be sent.');
    ctx.toast(world.live()?(state()?.note||'Spoken.'):'Spoken on this device.');
    done();
  }
  function page(id,title,items,parent,detail={}){ctx.show({id:'wait-speech-'+id,title,items,back:parent,...detail});}
  function choose(accept,read,ready){
    const input=document.createElement('input');
    input.type='file';input.accept=accept;
    input.onchange=async()=>{
      if(!input.files?.length)return;
      try {
        const entry=await read(input.files[0]);
        if(!ctx.isPage || ctx.isPage('wait-speech-formats'))ready(entry);
      }catch(error){ctx.toast(error.message);}
    };
    input.click();
  }
  function formats(visit=null){
    const next=()=>formats(visit),can=canSend(visit);
    const draft=(kind,label)=>ctx.edit(label,'',value=>send({kind,text:value},visit,next),next);
    function confirm(entry){
      validate(visit);
      page('confirm','Review '+entry.kind,[action('send','Send '+entry.kind,()=>send(entry,visit,next))],next,{description:entry.text});
    }
    const items=[
      action('text','Speak text',()=>draft('text','Speech · up to 500 characters'),!can),
      action('script','Share script text',()=>draft('script','Script · up to 12,000 characters'),!can),
      action('script-file','Choose script file',()=>choose('.txt,.js,.mjs,.json,text/plain',async file=>{
        if(file.size>48000)throw Error('Script exceeds the 12,000 character limit.');
        const entry=chatEntry({kind:'script',text:await file.text()});
        if(!entry)throw Error('Choose a script of 1–12,000 characters.');
        return entry;
      },confirm),!can),
      action('audio-file','Choose audio file',()=>choose('audio/*',audioFileEntry,confirm),!can),
      action('record','Record spoken words',()=>recordWords(ctx,entry=>{validate(visit);confirm(entry);},next),!can||
        !navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder || !(globalThis.AudioContext||globalThis.webkitAudioContext)),
      action('heard','Heard entries',()=>history(0,next))
    ];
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
  formats();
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

function playAudio(ctx,item,back,offset=0){
  const entry=item.entry,player=new Audio();
  const clips=entry.words||[{text:entry.text,data:entry.data}];
  const items=clips.slice(offset,offset+8).map((clip,index)=>action('play-'+(offset+index),'Play '+clip.text,async()=>{
    player.pause();
    player.src='data:'+(entry.words?'audio/wav':entry.mime)+';base64,'+clip.data;
    await player.play();
  }));
  items.push(action('stop','Stop playback',()=>player.pause()));
  if(offset)items.push(action('prev','Previous words',()=>playAudio(ctx,item,back,offset-8)));
  if(clips.length>offset+8)items.push(action('next','More words',()=>playAudio(ctx,item,back,offset+8)));
  ctx.show({id:'wait-speech-audio',title:item.name+' · audio',items,description:entry.text,back,onClose(){player.pause();player.removeAttribute('src');}});
}
