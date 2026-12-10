export async function gather(pc,description,browser){
  await pc.setLocalDescription(description);
  if(pc.iceGatheringState!=='complete')await new Promise((resolve,reject)=>{
    function finish(){
      if(pc.iceGatheringState==='complete' || pc.signalingState==='closed'){
        cleanup();resolve();
      }
    }
    function cleanup(){
      pc.removeEventListener('icegatheringstatechange',finish);
      pc.removeEventListener('signalingstatechange',finish);browser.clearTimeout(timer);
    }
    const timer=browser.setTimeout(()=>{cleanup();reject(Error('Direct network discovery timed out. Create a fresh invitation.'));},12000);
    pc.addEventListener('icegatheringstatechange',finish);pc.addEventListener('signalingstatechange',finish);
    finish();
  });
  if(!pc.localDescription || pc.signalingState==='closed')throw Error('Connection invitation closed.');
  return pc.localDescription;
}
