// Only the local, signed title receives a port, never a child frame or external document.
(() => {
  if (window !== window.top || location.origin !== 'https://appassets.androidplatform.net') return;
  let port, current = {recorder:{}, atlas:{}};
  const queue = [];
  function attach(event) {
    if(event.data !== 'max.android.v1' || event.ports.length !== 1 || port)return;
    port = event.ports[0];
    window.removeEventListener('message', attach);
    port.onmessage = ({data}) => {
      const next = JSON.parse(data);
      current = {...current, ...next};
      window.dispatchEvent(new CustomEvent('max-android-state', {detail: current}));
    };
    port.postMessage('ready');
    for(const command of queue)port.postMessage(command);
    queue.length = 0;
  }
  window.addEventListener('message', attach);
  Object.defineProperty(window,'maxAndroid',{value:Object.freeze({
    get state(){return current;},
    send(action,args={}) {
      const command=JSON.stringify({action,args});
      if(port)port.postMessage(command);
      else if(queue.length<16)queue.push(command);
    }
  })});
})();
