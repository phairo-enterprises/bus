// Private canonical-key receiving component. No DOM root/panel creation,
// transport, input, persistence or network. A trusted owner provides one
// consented decoder source per opaque native session. Multiple placements
// borrow that same frame; visibility demand is reference counted.
const idPattern=/^[a-f0-9]{32}$/;
const validId=id=>typeof id==='string'&&idPattern.test(id);
const finitePositive=n=>Number.isFinite(n)&&n>0;
export function createPhoneKeySurfaces({createCanvas,deviceScale,pixelBudget}={}){
  if(typeof createCanvas!=='function'||typeof deviceScale!=='function'||!Number.isSafeInteger(pixelBudget)||pixelBudget<1)throw TypeError('Explicit canvas, device scale and measured pixel budget required');
  const sessions=new Map(),keys=new Map();
  function register(sessionId,source){
    if(!validId(sessionId)||sessions.has(sessionId)||!source||!['drawable','revision','setVisible','close'].every(k=>typeof source[k]==='function'))throw Error('A unique native-consented frame source is required');
    sessions.set(sessionId,{source,keys:new Set(),worldDemands:new Set(),demand:false});
  }
  function visible(entry){
    const k=entry.key,board=k.closest('.command-board');
    if(!k.isConnected||!board||board.hidden||board.inert||k.hidden||k.inert||k.hasAttribute('data-concealed'))return false;
    const r=k.getBoundingClientRect();return finitePositive(r.width)&&finitePositive(r.height);
  }
  function clear(entry){entry.canvas.width=entry.canvas.height=0;entry.revision='';entry.size='';}
  function demand(session){
    let active=session.worldDemands.size>0;
    for(const entry of session.keys){const now=visible(entry);if(now)active=true;else clear(entry);}
    if(active!==session.demand){session.demand=active;session.source.setVisible(active);}
  }
  function sizeFor(rect,image){
    // Letterbox within the physical key face. Never upscale the incoming
    // image beyond either the actual key pixels or its native dimensions.
    const dpr=deviceScale();if(!finitePositive(dpr)||!finitePositive(image.displayWidth)||!finitePositive(image.displayHeight))return null;
    const maxW=Math.max(1,Math.floor(rect.width*dpr)),maxH=Math.max(1,Math.floor(rect.height*dpr));
    const scale=Math.min(1,maxW/image.displayWidth,maxH/image.displayHeight,
      Math.sqrt(pixelBudget/(image.displayWidth*image.displayHeight)));
    return [Math.max(1,Math.floor(image.displayWidth*scale)),Math.max(1,Math.floor(image.displayHeight*scale))];
  }
  function render(session,entry){
    if(!visible(entry)){clear(entry);return false;}
    const revision=session.source.revision(),source=session.source.drawable();
    if(!revision||!source?.image){clear(entry);return false;}
    const dimensions=sizeFor(entry.key.getBoundingClientRect(),source.image);
    if(!dimensions){clear(entry);return false;}
    const [w,h]=dimensions,size=w+'x'+h;
    if(entry.revision===revision&&entry.size===size)return true;
    if(entry.canvas.width!==w)entry.canvas.width=w;if(entry.canvas.height!==h)entry.canvas.height=h;
    const ctx=entry.canvas.getContext('2d',{alpha:false});if(!ctx){clear(entry);return false;}
    // Borrow a native output VideoFrame only for a synchronous draw. No
    // screenshot, blob, image URL, data URLs or retained frame copies in JS.
    try{ctx.drawImage(source.image,0,0,w,h);entry.revision=revision;entry.size=size;return true;}
    catch{clear(entry);return false;}
  }
  function attach(sessionId,key){
    const session=sessions.get(sessionId);
    if(!session||!key?.matches('button.cb-key')||!key.closest('.command-board'))throw Error('Only an existing canonical command key may host a phone frame');
    if(keys.has(key))detach(key);
    const canvas=createCanvas();canvas.className='cb-phone-frame';canvas.setAttribute('aria-hidden','true');canvas.width=canvas.height=0;
    // Placement follows the existing key face; no separate panel, control or
    // arbitrary native window. The existing command key remains interactive.
    Object.assign(canvas.style,{position:'absolute',inset:'15% 3% 3%',width:'94%',height:'82%',objectFit:'contain',pointerEvents:'none'});
    key.append(canvas);const entry={key,canvas,sessionId,revision:'',size:''};keys.set(key,entry);session.keys.add(entry);
    demand(session);render(session,entry);return canvas;
  }
  function detach(key){
    const entry=keys.get(key);if(!entry)return false;
    const session=sessions.get(entry.sessionId);keys.delete(key);session?.keys.delete(entry);clear(entry);entry.canvas.remove();if(session)demand(session);return true;
  }
  function refresh(sessionId){const session=sessions.get(sessionId);if(!session)return 0;demand(session);let count=0;for(const entry of session.keys)if(render(session,entry))count++;return count;}
  // Existing world renderer may register a visible, authorized surface
  // demand; it receives the exact same drawable/revision, not a second stream.
  // No new world object or placement is created by this component.
  function setWorldVisible(sessionId,surfaceId,on){const session=sessions.get(sessionId);if(!session||typeof surfaceId!=='string'||!surfaceId)throw Error('Unknown source/surface');if(on===true)session.worldDemands.add(surfaceId);else session.worldDemands.delete(surfaceId);demand(session);}
  function worldDrawable(sessionId,surfaceId){const session=sessions.get(sessionId);if(!session?.worldDemands.has(surfaceId))return null;return session.source.drawable();}
  function worldRevision(sessionId,surfaceId){const session=sessions.get(sessionId);return session?.worldDemands.has(surfaceId)?session.source.revision():'';}
  function stop(sessionId){const session=sessions.get(sessionId);if(!session)return false;for(const entry of [...session.keys])detach(entry.key);session.worldDemands.clear();demand(session);session.source.close();sessions.delete(sessionId);return true;}
  function close(){for(const id of [...sessions.keys()])stop(id);}
  return {register,attach,detach,refresh,setWorldVisible,worldDrawable,worldRevision,stop,close};
}
