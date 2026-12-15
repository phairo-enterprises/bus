import {COMMA_DIRECT_ORIGIN,isCommaLocalOrigin} from './comma-input.js';
import {localPair,acceptsChunk,receivePairedDrive,importCommaDeviceDrive} from './comma-trail-panel.js';
import {createPhoneHandoffLink} from './comma-phone-handoff.js';
import {directCarGuidance} from './live-car.js';

const item=(id,label,run)=>({id,label,run});
let connection;
// A validated opener can advertise the live hint without sending any drive.
// The first View Car click authorizes the existing paired transfer.
export function discoverPairedCar(browser,available){
  const url=browser.location;
  if(url.origin!=='https://backupstrats.com'||new URLSearchParams(url.search).get('open')!=='comma')return;
  const embedded=new URLSearchParams(url.hash.slice(1)).get('mode')==='embedded' && browser.parent!==browser;
  const pair=localPair(url.hash,embedded?browser.parent:browser.opener);
  if(!pair||pair.opener.closed)return;
  function receive(event){
    const msg=event.data,caps=msg?.capabilities;
    if(pair.opener.closed || event.source!==pair.opener || event.origin!==pair.origin || msg?.pair!==pair.pair ||
        msg.type!=='wf.comma.capabilities' || caps?.schema!=='wf.comma.capabilities.v1' ||
        caps.transport!=='bridge' || caps.chunk?.schema!=='wf.comma.trail.v1' ||
        caps.chunk.ack!==true || caps.chunk.liveHintMs!==1500)return;
    browser.removeEventListener('message',receive);
    const connect=()=>{
      const source=pairedSource();
      if(source.pair?.opener!==pair.opener || source.pair.origin!==pair.origin || source.pair.pair!==pair.pair)
        throw Error('Reopen MAX from the Comma Wi-Fi page.');
      if(!source.active)source.toggle();
    };
    available(connect);
    // A closed source cannot renew a connection. No network probes or retries
    // against the local address originate from the public page.
    if(browser.setInterval){
      const timer=browser.setInterval(()=>{
        if(!pair.opener.closed)return;
        browser.clearInterval(timer);
        if(connection?.pair?.opener===pair.opener && connection.active)connection.toggle();
        available(null);
      },1000);
      browser.addEventListener('pagehide',({persisted})=>{
        if(!persisted)browser.clearInterval(timer);
      },{once:true});
    }
  }
  browser.addEventListener('message',receive);
  pair.opener.postMessage({type:'wf.comma.discover',pair:pair.pair},pair.origin);
}
function pairedSource(){
  if(connection)return connection;
  const embedded=new URLSearchParams(location.hash.slice(1)).get('mode')==='embedded' && window.parent!==window;
  const pair=localPair(location.hash,embedded?window.parent:window.opener);
  const handoff=createPhoneHandoffLink(document);
  let active=false,busy=false,status='',generation=0;
  const send=(type,extra={})=>pair.opener.postMessage({type,pair:pair.pair,...extra},pair.origin);
  if(pair)window.addEventListener('message',async event=>{
    if(!active||busy||!acceptsChunk(pair,event))return;
    busy=true;
    const origin=generation;
    try{
      const {chunk,result}=await receivePairedDrive(event.data);
      if(!active||origin!==generation)return;
      send('wf.comma.ack',{trip:chunk.trip,segment:chunk.segment,next:result.next});
      status='Saved '+result.next+' samples · '+chunk.trip+' / '+chunk.segment;
    }catch(error){
      if(active && origin===generation){status=error.message;send('wf.comma.error',{message:status});}
    }finally{busy=false;}
  });
  connection={pair,handoff,get active(){return active;},get status(){return status;},
    toggle(){
      if(active){
        active=false;generation++;status='Phone link disconnected.';
        document.dispatchEvent(new CustomEvent('wf-comma-stale',{detail:{reason:'disconnected'}}));
        return;
      }
      if(!pair || pair.opener.closed)throw Error('Reopen the game from the Comma Wi-Fi page.');
      active=true;generation++;status='Waiting for a drive from '+pair.origin;send('wf.comma.ready');
    }};
  return connection;
}

export function openPassConnection(ctx,back){
  const link=pairedSource(),native=directCarGuidance(window),refresh=()=>openPassConnection(ctx,back);
  const items=[];
  async function archives(offset=0){
    if(!isCommaLocalOrigin(location))throw Error('Open the nearby Comma to view local archives.');
    const res=await fetch('/wf-trails/runs?offset='+offset,{mode:'same-origin',cache:'no-store'});
    if(!res.ok)throw Error('Recorded drives are unavailable.');
    const data=await res.json();
    const entries=data.runs.map(r=>{
      if(!/^[a-f0-9]{32}$/.test(r.trip))throw Error('Invalid Comma trip identifier.');
      return item(r.trip,r.trip,()=>ctx.show({id:'passapp-device-trip',title:'Recorded Comma drive',description:r.trip,items:[
        item('import','Import drive',async()=>{const saved=await importCommaDeviceDrive(r.trip);ctx.toast('Saved '+saved.added+' samples.');back();}),
        item('download','Download original capture',()=>{
          const link=document.createElement('a');link.href='/wf-trails/archive?trip='+r.trip;link.download=r.trip+'.json';link.click();
        })],back:()=>archives(offset)}));
    });
    if(offset)entries.push(item('previous','Newer drives',()=>archives(Math.max(0,offset-50))));
    if(data.more)entries.push(item('next','Older drives',()=>archives(offset+50)));
    ctx.show({id:'passapp-device',title:'Drives on the Comma',description:entries.length?'':'No recorded drives.',items:entries,back:refresh});
  }
  if(link.pair)items.push(item('pair',link.active?'Disconnect Comma':'Connect paired Comma',()=>{link.toggle();refresh();}));
  if(isCommaLocalOrigin(location))items.push(item('archives','Drives on the Comma',()=>archives()));
  else if(!link.pair && !native){
    // An early menu visit can precede Android's port offer. Retire the
    // browser fallback on arrival, including a queued key activation.
    window.addEventListener('max-android-ready',refresh,{once:true});
    items.push(item('nearby','Open nearby Comma',()=>{
      if(!directCarGuidance(window))location.assign(COMMA_DIRECT_ORIGIN+'/');
    }));
  }
  items.push(item('foot','Continue on foot',()=>{
    if(link.handoff.hidden)throw Error('A fresh parked observation is required.');
    link.handoff.click();
    if(link.handoff.hidden)throw Error('Parked observation expired.');
  }),item('refresh','Refresh connection',refresh));
  ctx.show({id:'passapp-source',title:'Comma connection',onClose:()=>window.removeEventListener('max-android-ready',refresh),
    description:link.status||native||(
    link.pair?'Paired source · '+link.pair.origin:isCommaLocalOrigin(location)?'On the Comma Wi-Fi game.':
      'Join the parked Comma Wi-Fi, then open the nearby game.'),items,back});
}
