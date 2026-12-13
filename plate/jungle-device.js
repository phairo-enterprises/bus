// This local record is separate from the World position. Opening the stage
// must never overwrite an older parked scene or reissue a paid starter.
export const jungleKey='max.local-demo.jungle.v1';

export function jungleDevice(storage){
  let prior=storage.getItem(jungleKey);
  const saved=prior===null?null:JSON.parse(prior);
  if(prior!==null && (saved?.version!==1 || !saved.schedule || !saved.schedule.ticket))
    throw Error('Invalid saved Jungle ticket.');
  function current(){
    if(storage.getItem(jungleKey)!==prior)throw Error('The local race changed in another window.');
  }
  function write(schedule,scene){
    const text=JSON.stringify({version:1,schedule,...(scene?{scene}:{})});
    current();
    if(text===prior)return;
    storage.setItem(jungleKey,text);
    if(storage.getItem(jungleKey)!==text)throw Error('The local race could not be saved.');
    prior=text;
  }
  return {saved,write,current};
}
