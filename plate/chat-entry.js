import {normalizeAudioEntry} from './chat-audio.js';

export const audioWireLimit=720*1024;
const partSize=8192;
export function chatEntry(value) {
  if(typeof value==='string') value={kind:'text',text:value};
  if(!value || typeof value!=='object')return null;
  if(value.kind==='audio')return normalizeAudioEntry(value);
  if(!['text','script'].includes(value.kind) || typeof value.text!=='string' ||
      !value.text.trim() || value.text.length>(value.kind==='text'?500:12000))return null;
  return {kind:value.kind,text:value.text};
}

// RTC channels are ordered. Only one partially assembled event is retained per listener link.
export function entryPackets(entry,eventId,rich) {
  if(entry.kind==='text')return [{t:'utterance',eventId,text:entry.text}];
  if(!rich)throw Error('A nearby listener needs the updated chat client for this entry.');
  const wire=JSON.stringify(entry);
  if(wire.length>audioWireLimit)throw Error('This entry exceeds the peer transfer limit.');
  const count=Math.ceil(wire.length/partSize),packets=[];
  for(let index=0;index<count;index++)packets.push({t:'entry-part',eventId,index,count,data:wire.slice(index*partSize,(index+1)*partSize)});
  return packets;
}
export function receiveEntry(link,m) {
  if(m.t==='utterance')return chatEntry(m.text);
  if(m.t!=='entry-part' || !Number.isInteger(m.index) || !Number.isInteger(m.count) || m.index<0 ||
     m.index>=m.count || m.count>Math.ceil(audioWireLimit/partSize) || typeof m.data!=='string' || !m.data.length ||
     m.data.length>partSize || (m.index<m.count-1 && m.data.length!==partSize))throw Error('Invalid spatial chat transfer.');
  if(m.index===0)link.parts={eventId:m.eventId,count:m.count,pieces:[]};
  const parts=link.parts;
  if(parts?.eventId!==m.eventId || parts.count!==m.count || parts.pieces.length!==m.index)throw Error('Incomplete spatial chat transfer.');
  parts.pieces.push(m.data);
  if(parts.pieces.length!==parts.count)return undefined;
  delete link.parts;
  return chatEntry(JSON.parse(parts.pieces.join('')));
}
