// Injected by the native Windows host only. A URL hint never grants a capability.
(() => {
  if(window!==window.top||location.origin!=='https://backupstrats.com'||!['/','/index.html'].includes(location.pathname)||!window.chrome?.webview)return;
  let pending=null;
  window.chrome.webview.addEventListener('message',event=>{
    if(event.data?.type!=='max-phone.v1'||!pending)return;
    const done=pending;pending=null;clearTimeout(done.timer);done.resolve(event.data);
  });
  Object.defineProperty(window,'maxWindowsPhone',{value:Object.freeze({
    request(command){
      if(command!=='devices'&&!/^(embed|external):[a-f0-9]{32}$/.test(command))return Promise.reject(Error('Unsupported phone command.'));
      if(pending)return Promise.reject(Error('Phone command already running.'));
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{pending=null;reject(Error('Phone command timed out.'));},30000);
        pending={resolve,reject,timer};
        window.chrome.webview.postMessage('max-phone.v1:'+command);
      });
    }
  }),configurable:false,writable:false});
})();
