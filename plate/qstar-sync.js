// One unacknowledged page per direction. Cursors belong to a single connection
// and only index the sender's append order. Reconnecting starts a fresh ID
// comparison against validated, retained entries, even for equal-size forks.
const pageSize=32,byteLimit=32*1024,retryMs=4000;
const encoder=new TextEncoder();
const size=value=>encoder.encode(JSON.stringify(value)).byteLength;
const index=n=>Number.isSafeInteger(n) && n>=0;
const eventIds=ids=>Array.isArray(ids) && ids.length<=pageSize && new Set(ids).size===ids.length &&
  ids.every(id=>typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id));

export function journalSync({ids,entries,send,admit,now}){
  let modern=null,cursor=0,outgoing=null,incoming=null,sentAt=0,through=0,head=0;
  function announce(){
    if(!modern || outgoing || cursor===ids.length)return;
    // Reserve space for the JSON envelope. Every admitted entry has at most
    // 8,192 UTF-16 code units, so even the widest first entry fits a page.
    const page=[];
    let bytes=256;
    for(let i=cursor;i<ids.length && page.length<pageSize;i++){
      bytes+=size(entries.get(ids[i]))+1;
      if(bytes>byteLimit)break;
      page.push(ids[i]);
    }
    outgoing={kind:'inventory',start:cursor,head:ids.length,ids:page};
    sentAt=now();
    send(outgoing);
  }
  function legacyPage(){
    const end=Math.min(cursor+pageSize,ids.length);
    while(cursor<end && send({kind:'event',entry:entries.get(ids[cursor])}))cursor++;
  }
  function presence(packet,match){
    modern??=packet.journal===1;
    // An older retry can follow a newer heartbeat on an ordered channel.
    // The remote journal is append-only until the connection closes.
    head=Math.max(head,packet.head);
    if(match){
      through=Math.max(through,ids.length);
      cursor=ids.length;
      outgoing=null;
      if(incoming && incoming.end<=through)incoming=null;
    }else if(!modern){
      // Old clients cannot request IDs. Limit replay to one window per pulse.
      if(cursor===ids.length)cursor=0;
      legacyPage();
    }else{
      if(outgoing && now()-sentAt>=retryMs){
        // A lost request, payload or receipt restarts with IDs. Already
        // committed entries are skipped even after a partial write failure.
        sentAt=now();
        send(outgoing);
      }else announce();
    }
  }
  async function receive(packet){
    if(!modern || !index(packet.start))return;
    const {kind,start}=packet;
    if(kind==='inventory'){
      if(!eventIds(packet.ids) || !packet.ids.length || !index(packet.head) ||
         start+packet.ids.length>packet.head)return;
      head=Math.max(head,packet.head);
      // A matching digest can advance the sender's cursor before the
      // reciprocal presence arrives. A retry cannot replace a pending page.
      if(start>entries.size || incoming && start!==incoming.start && incoming.missing.some(id=>!entries.has(id)))return;
      const missing=packet.ids.filter(id=>!entries.has(id));
      const end=start+packet.ids.length;
      incoming=missing.length?{start,end,missing}:null;
      if(!missing.length)through=Math.max(through,end);
      send({kind:'missing',start,ids:missing});
    }else if(kind==='missing'){
      if(start!==outgoing?.start || !eventIds(packet.ids) ||
         !packet.ids.every(id=>outgoing.ids.includes(id)))return;
      if(packet.ids.length){
        send({kind:'batch',start,entries:packet.ids.map(id=>entries.get(id))});
      }else{
        cursor+=outgoing.ids.length;
        outgoing=null;
        announce();
      }
    }else if(kind==='batch'){
      if(start!==incoming?.start || !Array.isArray(packet.entries) ||
         packet.entries.length!==incoming.missing.length || size(packet)>byteLimit ||
         !packet.entries.every((entry,i)=>entry?.body?.id===incoming.missing[i]))return;
      for(const entry of packet.entries){
        if(!entries.has(entry.body.id) && !await admit(entry))return;
      }
      through=Math.max(through,incoming.end);
      incoming=null;
      send({kind:'missing',start,ids:[]});
    }
  }
  return {presence,receive,
    changed(){
      if(modern)announce();
      else if(modern===false && cursor===ids.length-1)legacyPage();
    },
    get catchingUp(){return modern?(incoming!==null || through<head):entries.size<head;}
  };
}
