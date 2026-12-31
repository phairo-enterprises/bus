// Injected by the native Windows host only. A URL hint never grants a capability.
(() => {
  if(window!==window.top||location.origin!=='https://backupstrats.com'||!['/','/index.html'].includes(location.pathname)||!window.chrome?.webview)return;
  let pending=null,parked=null;
  const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const send=(requestId,command)=>window.chrome.webview.postMessage('max-phone.v1:'+requestId+':'+command);
  const activity=(active,requestId)=>window.dispatchEvent(new CustomEvent('max-phone-activity',{detail:{active,requestId}}));
  window.chrome.webview.addEventListener('message',event=>{
    const msg=event.data,r=msg?.result;
    if(msg?.type!=='max-phone.v1'||typeof msg.requestId!=='string'||!r)return;
    if(r.state==='released'&&parked===msg.requestId){parked=null;activity(false,msg.requestId);return;}
    if(!pending||pending.id!==msg.requestId)return;
    if(r.state==='prepare'){parked=msg.requestId;activity(true,msg.requestId);send(msg.requestId,'parked');return;}
    const done=pending;pending=null;clearTimeout(done.timer);done.resolve(r);
  });
  function cancel(){
    if(!pending)return;
    const old=pending;pending=null;clearTimeout(old.timer);old.reject(Error('Phone command cancelled.'));
  }
  Object.defineProperty(window,'maxWindowsPhone',{value:Object.freeze({
    request(command){
      if(command!=='devices'&&command!=='stop'&&!/^(view|embed|external):[a-f0-9]{32}$/.test(command))return Promise.reject(Error('Unsupported phone command.'));
      if(command==='stop')cancel();
      else if(pending)return Promise.reject(Error('Phone command already running.'));
      return new Promise((resolve,reject)=>{
        const requestId=id();
        const timer=setTimeout(()=>{if(pending?.id!==requestId)return;pending=null;send(id(),'stop');reject(Error('Phone command timed out.'));},30000);
        pending={id:requestId,resolve,reject,timer};
        send(requestId,command);
      });
    }
  }),configurable:false,writable:false});
})();
