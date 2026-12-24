// The clean OBS view and the game share the original v1 frame format.
// Ask for listeners before structured-cloning the courtyard on a playing tab.
export const programFrameMs=50;
const poll='plate-program:poll', watching='plate-program:watching';
const legacyQuery='plate-program:find-window';

export function createProgramFeed(channel,{receive,service,now=()=>performance.now()}={}) {
  let viewerUntil=-Infinity, legacyUntil=-Infinity;
  let nextPoll=0, nextLegacyCheck=0, lastFrame=-Infinity;
  function legacyViewer(event){
    if(event.source!==service.controller || event.data!==watching)return;
    const time=now();
    legacyUntil=time+5000;
    nextLegacyCheck=time+2000;
  }
  if(receive){
    channel.onmessage=({data})=>{
      if(data===poll)channel.postMessage(watching);
      else if(typeof data==='object')receive(data);
    };
    channel.postMessage(watching);
  }else{
    channel.onmessage=({data})=>{
      if(data===watching){
        viewerUntil=now()+5000;
        nextLegacyCheck=viewerUntil;
      }
    };
    service?.addEventListener('message',legacyViewer);
  }
  return {
    frameDue(time){
      if(time>=nextPoll){
        channel.postMessage(poll);
        nextPoll=time+2000;
      }
      // A monitor left open on an earlier build only listens. Its window URL
      // remains discoverable even if the monitor is backgrounded or in OBS.
      if(time>=nextLegacyCheck){
        nextLegacyCheck=time+60000;
        try{service?.controller?.postMessage(legacyQuery);}catch{} // A controller can retire mid-frame.
      }
      if(time>=Math.max(viewerUntil,legacyUntil) || time-lastFrame<=programFrameMs)return false;
      lastFrame=time;
      return true;
    },
    send:frame=>channel.postMessage(frame),
    close(){
      if(!receive)service?.removeEventListener('message',legacyViewer);
      channel.close();
    }
  };
}
