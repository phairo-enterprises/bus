const limit=512*1024, rate=16000, maxWords=96, durationMs=15000;
const formats=new Set(['audio/mpeg','audio/mp4','audio/ogg','audio/webm','audio/wav','audio/flac','audio/aac']);
const extensions={mp3:'audio/mpeg',m4a:'audio/mp4',mp4:'audio/mp4',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',webm:'audio/webm',wav:'audio/wav',flac:'audio/flac',aac:'audio/aac'};
function label(value,max){
  if(typeof value!=='string'||value.length>max)return '';
  return value.replace(/[\u0000-\u001f\u007f]/g,' ').trim();
}
function byteLength(data){
  if(typeof data!=='string'||!data.length||data.length>4*Math.ceil(limit/3)||data.length%4||
      /[^A-Za-z0-9+/=]/.test(data))return 0;
  if(data.slice(0,-2).includes('=') || (data.at(-2)==='=' && data.at(-1)!=='='))return 0;
  return data.length/4*3-(data.endsWith('==')?2:data.endsWith('=')?1:0);
}
export function normalizeAudioEntry(value){
  if(value?.kind!=='audio')return null;
  const text=label(value.text,500);
  if(!text)return null;
  if(value.words!==undefined){
    if(!Array.isArray(value.words)||!value.words.length||value.words.length>maxWords)return null;
    const words=[];
    let total=0;
    for(const word of value.words){
      const name=label(word?.text,100),size=byteLength(word?.data);
      if(!name||/\s/u.test(name)||size<=44||(total+=size)>limit)return null;
      if(!isWordWav(word.data,size))return null;
      words.push({text:name,data:word.data});
    }
    if(words.map(w=>w.text).join(' ')!==text)return null;
    return {kind:'audio',text,words};
  }
  const size=byteLength(value.data);
  if(!formats.has(value.mime)||!size||size>limit)return null;
  return {kind:'audio',text,mime:value.mime,data:value.data};
}
function asBase64(bytes){
  let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
function isWordWav(data,size){
  if((size-44)%2)return false;
  const header=atob(data.slice(0,60)),expected=wavHeader(size-44);
  return expected.every((value,i)=>header.charCodeAt(i)===value);
}
function wavHeader(length){
  const header=new Uint8Array(44),view=new DataView(header.buffer);
  const tag=(i,s)=>{for(const c of s)header[i++]=c.charCodeAt(0);};
  tag(0,'RIFF');view.setUint32(4,36+length,true);tag(8,'WAVEfmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);
  view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,length,true);
  return header;
}
function wav(samples){
  const bytes=new Uint8Array(44+samples.length*2),view=new DataView(bytes.buffer);
  bytes.set(wavHeader(samples.length*2));
  for(let i=0;i<samples.length;i++)view.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);
  return asBase64(bytes);
}
function tokens(transcript,language){
  const text=label(transcript,500);
  // Preserve punctuation on spaced words. For writing systems without spaces
  // the browser's language segmenter supplies the transcript's word breaks.
  if(text && !/\s/u.test(text) && /[\p{Script=Han}\p{Script=Thai}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) && globalThis.Intl?.Segmenter){
    return [...new Intl.Segmenter(language,{granularity:'word'}).segment(text)].filter(w=>w.isWordLike).map(w=>w.segment);
  }
  return text?text.split(/\s+/u):[];
}
// A recognizer supplies the text. Local silence and energy minima supply
// approximate word boundaries when its result lacks per-word timestamps.
export function spokenAudioEntry(samples,transcript,language){
  const names=tokens(transcript,language),step=rate/100;
  if(!names.length||names.length>maxWords||names.join(' ').length>500||names.some(s=>s.length>100))throw Error('Enter a transcript of up to 500 characters and 96 words.');
  if(samples.length>rate*durationMs/1000 || samples.length<step)throw Error('Record up to 15 seconds of speech.');
  const energy=[];
  for(let i=0;i<samples.length;i+=step){
    const end=Math.min(i+step,samples.length);
    let sum=0;
    for(let j=i;j<end;j++)sum+=samples[j]*samples[j];
    energy.push(Math.sqrt(sum/(end-i)));
  }
  const peak=Math.max(...energy),threshold=Math.max(.0008,peak*.025);
  if(peak<=threshold)throw Error('No speech was audible. Record again.');
  let first=Math.max(0,energy.findIndex(e=>e>=threshold)-2),last=energy.length;
  while(last>first && energy[last-1]<threshold)last--;
  last=Math.min(energy.length,last+2);
  if(last-first<names.length*2)throw Error('The transcript has too many words for this recording.');
  const weights=names.map(s=>Math.sqrt([...s].length)),weightSum=weights.reduce((a,b)=>a+b);
  let cumulative=0;
  const boundaries=[first];
  for(let i=0;i<names.length-1;i++){
    cumulative+=weights[i];
    const expected=first+(last-first)*cumulative/weightSum;
    const range=Math.max(4,(last-first)/names.length);
    const lo=boundaries.at(-1)+2,hi=last-2*(names.length-1-i);
    let best=lo,bestScore=Infinity;
    for(let j=lo;j<=hi;j++){
      const trough=(energy[j-1]+energy[j])/2/peak;
      const score=trough+.18*((j-expected)/range)**2;
      if(score<bestScore){best=j;bestScore=score;}
    }
    boundaries.push(best);
  }
  boundaries.push(last);
  return {kind:'audio',text:names.join(' '),words:names.map((text,i)=>({
    text,data:wav(samples.subarray(boundaries[i]*step,boundaries[i+1]*step))
  }))};
}
function element(tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
}
function button(name){
  const el=element('button',name);el.type='button';return el;
}
export function audioEntryView(entry){
  const root=element('div'),player=element('audio');
  player.controls=true;player.preload='none';
  if(entry.words){
    const list=element('span');
    for(const word of entry.words){
      const play=button('♪ '+word.text);play.setAttribute('aria-label','Play word '+word.text);
      play.onclick=()=>{
        player.src='data:audio/wav;base64,'+word.data;player.hidden=false;
        player.setAttribute('aria-label',word.text);player.play().catch(()=>{});
      };
      list.append(play,document.createTextNode(' '));
    }
    player.hidden=true;root.append(list);
  }else{
    const name=element('span','♪ '+entry.text);
    player.src='data:'+entry.mime+';base64,'+entry.data;
    player.setAttribute('aria-label','Play '+entry.text);root.append(name);
  }
  root.append(player);return root;
}
export async function readPcm(blob,context){
  const decoded=await context.decodeAudioData(await blob.arrayBuffer()),input=decoded.getChannelData(0);
  const ratio=decoded.sampleRate/rate,length=Math.min(rate*durationMs/1000,Math.floor(input.length/ratio));
  const samples=new Float32Array(length);
  for(let i=0;i<length;i++){
    const start=Math.floor(i*ratio),end=Math.min(input.length,Math.max(start+1,Math.floor((i+1)*ratio)));
    let sum=0;for(let j=start;j<end;j++)sum+=input[j];
    samples[i]=sum/(end-start);
  }
  return samples;
}
export async function audioFileEntry(file){
  const type=file.type.toLowerCase().split(';')[0];
  const mime=formats.has(type)?type:extensions[file.name.split('.').at(-1).toLowerCase()];
  if(!mime)throw Error('Choose a WAV, MP3, M4A, AAC, FLAC, Ogg or WebM audio file.');
  if(!file.size||file.size>limit)throw Error('Audio files must be between 1 byte and 512 KiB.');
  return {kind:'audio',text:label(file.name.slice(0,500),500)||'Audio',mime,data:asBase64(new Uint8Array(await file.arrayBuffer()))};
}
export function createAudioComposer(sendEntry){
  const root=element('details'),summary=element('summary','Audio'),fileLabel=element('label','Audio file (up to 512 KiB) '),file=element('input');
  file.type='file';file.accept='audio/*';fileLabel.append(file);
  const record=button('Record speech'),pack=button('Enable on-device transcription');
  const transcriptLabel=element('label','Transcript '),transcript=element('textarea'),send=button('Send audio');
  transcript.maxLength=500;transcriptLabel.append(transcript);transcriptLabel.hidden=true;
  const status=element('p');status.setAttribute('role','status');send.disabled=true;
  root.append(summary,fileLabel,record,pack,transcriptLabel,send,status);
  const Recognition=globalThis.SpeechRecognition??globalThis.webkitSpeechRecognition;
  const hasLocal=Recognition && 'processLocally' in Recognition.prototype;
  const language=navigator.language||'en-US',options={langs:[language],processLocally:true,quality:'dictation'};
  pack.hidden=!hasLocal||typeof Recognition.install!=='function';
  pack.onclick=async()=>{
    pack.disabled=true;
    try{
      const installed=await Recognition.install(options);
      status.textContent=installed?'On-device transcription is ready.':'The language pack is unavailable. The transcript can be entered after recording.';
      if(installed)pack.hidden=true;
    }catch{status.textContent='The language pack is unavailable. The transcript can be entered after recording.';}
    finally{pack.disabled=false;}
  };
  const AudioEngine=globalThis.AudioContext??globalThis.webkitAudioContext;
  record.disabled=!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder||!AudioEngine;
  if(record.disabled)record.title='Microphone recording requires a supported browser and secure connection.';
  let capture=null,samples=null,pending=false,recordingId=0;
  function refresh(){
    send.disabled=Boolean(capture)||pending||!(file.files?.length || (samples && transcript.value.trim()));
  }
  file.onchange=()=>{recordingId++;samples=null;transcript.value='';transcriptLabel.hidden=true;status.textContent='';refresh();};
  transcript.addEventListener('input',refresh);
  function stop(c){
    clearTimeout(c.timer);
    if(c.recorder?.state==='recording')c.recorder.stop();
    try{c.recognition?.stop();}catch{}
    c.stream?.getTracks().forEach(t=>t.stop());
  }
  function release(c){
    clearTimeout(c.timer);c.observer.disconnect();c.dialog?.removeEventListener('close',c.cancel);
    c.stream?.getTracks().forEach(t=>t.stop());
    c.context?.close().catch(()=>{});
    if(capture===c){capture=null;file.disabled=false;record.textContent='Record speech';record.disabled=false;refresh();}
  }
  root.addEventListener('toggle',()=>{if(!root.open)capture?.cancel();});
  record.onclick=async()=>{
    if(capture){record.disabled=true;stop(capture);return;}
    const c={dialog:root.closest('dialog'),id:++recordingId};capture=c;
    c.cancel=()=>{c.discard=true;stop(c);release(c);};
    c.dialog?.addEventListener('close',c.cancel,{once:true});
    c.observer=new MutationObserver(()=>{if(!root.isConnected||root.hidden)c.cancel();});
    c.observer.observe(document.body,{subtree:true,childList:true});
    c.observer.observe(root,{attributes:true,attributeFilter:['hidden']});
    samples=null;file.value='';file.disabled=true;record.disabled=true;
    transcript.value='';transcriptLabel.hidden=true;status.textContent='Opening microphone…';refresh();
    try{
      c.context=new AudioEngine();
      c.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}});
      if(c.discard){release(c);return;}
      c.recorder=new MediaRecorder(c.stream);
      const chunks=[];
      c.recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      c.recorder.onerror=()=>{status.textContent='Recording failed. Try again.';c.cancel();};
      c.recorder.onstop=async()=>{
        if(c.discard)return;
        try{
          const pcm=await readPcm(new Blob(chunks,{type:c.recorder.mimeType}),c.context);
          if(!c.discard){
            samples=pcm;transcriptLabel.hidden=false;
            status.textContent=transcript.value.trim()?'Review the words before sending.':'Enter the words from the recording to create playable word clips.';
          }
        }catch{if(!c.discard)status.textContent='The browser could not decode this recording.';}
        finally{release(c);}
      };
      c.recorder.start();c.timer=setTimeout(()=>stop(c),durationMs);
      record.textContent='Stop recording';record.disabled=false;status.textContent='Recording (up to 15 seconds)…';
      if(hasLocal){
        try{
          const r=new Recognition();r.processLocally=true;r.lang=language;r.continuous=true;r.interimResults=true;
          r.onresult=e=>{
            if(c.discard||c.edited||recordingId!==c.id)return;
            transcript.value=Array.from(e.results,result=>result[0].transcript.trim()).join(' ');refresh();
          };
          transcript.oninput=()=>{c.edited=true;};
          r.start(c.stream.getAudioTracks()[0]);c.recognition=r;
        }catch{/* Recording and transcript entry remain available. */}
      }
    }catch(e){status.textContent=e.name==='NotAllowedError'?'Microphone access was declined.':'The microphone could not start.';release(c);}
  };
  send.onclick=async()=>{
    if(send.disabled)return;
    pending=true;refresh();file.disabled=true;record.disabled=true;
    try{
      let entry;
      if(samples){entry=spokenAudioEntry(samples,transcript.value,language);}
      else entry=await audioFileEntry(file.files[0]);
      if(!await sendEntry(entry))throw Error('Audio was not sent. The recording or file is still selected.');
      recordingId++;samples=null;file.value='';transcript.value='';transcriptLabel.hidden=true;status.textContent='Audio sent.';
    }catch(e){status.textContent=e.message;}
    finally{pending=false;file.disabled=false;record.disabled=!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder||!AudioEngine;refresh();}
  };
  return root;
}
