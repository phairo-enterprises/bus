import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createQStarPeer} from '../plate/qstar-peer.js';
import {createQStarLinks} from '../plate/qstar-links.js';
import {openQStarGroups} from '../plate/qstar-group-commands.js';
import {openPickupGroup,currentPickupGroup} from '../plate/qstar-group-session.js';

const description={sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'};
class Connection {
  iceGatheringState='complete';
  signalingState='stable';
  createDataChannel(label){
    return this.channel={label,ordered:true,bufferedAmount:0,send(){},close(){this.readyState='closed';}};
  }
  createOffer(){return description;}
  createAnswer(){return description;}
  setLocalDescription(value){this.localDescription=value;}
  setRemoteDescription(value){this.remoteDescription=value;}
  close(){this.signalingState='closed';}
}
async function network(t){
  const venueId=crypto.randomUUID();
  async function device(name,RTC=Connection){
    const peer=await createQStarPeer({name,venueId}),pcs=[];
    const links=createQStarLinks(peer,{crypto,setTimeout,clearTimeout,
      RTCPeerConnection:class extends RTC{constructor(){super();pcs.push(this);}}});
    t.after(async()=>{links.close();await peer.close();});
    return {links,pcs,peer};
  }
  return {device,venueId};
}

test('cancel only one invitation alongside a second offer and established channel',async t=>{
  const {device}=await network(t);
  const {links,pcs}=await device('Rosa'),milo=await device('Milo'),ari=await device('Ari');
  const first=await links.offer(),[row]=links.pending();
  assert.equal(row.stage,'Awaiting answer');
  assert.equal(row.expiresAt,JSON.parse(first).value.expiresAt);
  assert.equal(links.codeFor(row.nonce),first);
  assert(!JSON.stringify(row).includes('sdp'));
  await links.finish(await milo.links.answer(first),row.nonce);
  assert.equal(links.pending()[0].stage,'Connecting');
  pcs[0].channel.readyState='open';
  pcs[0].channel.onopen();
  assert.equal(links.connected,1);
  assert.throws(()=>links.cancel(row.nonce),/no longer pending/);
  const second=await links.offer(),third=await links.offer();
  const [a,b]=links.pending(),late=pcs[1].channel.onopen;
  const reply=await ari.links.answer(second);
  await assert.rejects(links.finish(reply,b.nonce),/different invitation/);
  links.cancel(a.nonce);
  assert.throws(()=>links.codeFor(a.nonce));
  assert.equal(pcs[1].signalingState,'closed');
  assert.equal(pcs[1].channel.readyState,'closed');
  await assert.rejects(links.finish(reply),/No matching/);
  late();
  assert.equal(links.connected,1);
  assert.equal(pcs[0].channel.readyState,'open');
  assert.deepEqual(links.pending(),[b]);
  assert.equal(links.codeFor(b.nonce),third);
});

test('canceled answer consumes the invitation and rejects a late channel',async t=>{
  const {device}=await network(t);
  const {links,pcs}=await device('Milo'),host=await device('Host');
  const code=await host.links.offer(),answer=await links.answer(code);
  const [row]=links.pending(),late=pcs[0].ondatachannel;
  assert.equal(row.role,'answer');
  assert.equal(row.remoteName,'Host');
  assert.equal(links.codeFor(row.nonce),answer);
  links.cancel(row.nonce);
  const channel=new Connection().createDataChannel('max-qstar-journal/1');
  late({channel});
  assert.equal(channel.readyState,'closed');
  await assert.rejects(links.answer(code),/already been used/);
  assert.equal(links.connected,0);
  assert.deepEqual(links.pending(),[]);
});

test('a channel closing immediately on open cannot install a stale peer after disconnect',async t=>{
  const {device}=await network(t);
  const {links,pcs,peer}=await device('Milo'),guest=await device('Guest');
  await links.finish(await guest.links.answer(await links.offer()));
  const connect=t.mock.method(peer,'connect');
  pcs[0].channel.readyState='open';
  pcs[0].channel.onopen();
  pcs[0].channel.onclose();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(connect.mock.callCount(),0);
  assert.equal(links.connected,0);
});

test('cancellation during offer creation, answer creation and remote description blocks late resolution',async t=>{
  for(const blocked of ['createOffer','createAnswer','setRemoteDescription']){
    const {device}=await network(t),entered=Promise.withResolvers(),done=Promise.withResolvers();
    const {links,pcs}=await device('Pending',class extends Connection{
      [blocked](){entered.resolve();return done.promise;}
    });
    const remote=await device('Remote');
    const operation=blocked==='createOffer'?links.offer():blocked==='createAnswer'?
      links.answer(await remote.links.offer()):links.finish(await remote.links.answer(await links.offer()));
    await entered.promise;
    const [row]=links.pending(),late=pcs[0].channel?.onopen;
    assert.equal(row.stage,blocked==='setRemoteDescription'?'Connecting':'Preparing code');
    links.cancel(row.nonce);
    done.resolve(description);
    await assert.rejects(operation,/closed/);
    late?.();
    assert.deepEqual(links.pending(),[]);
    assert.equal(links.connected,0);
  }
});

test('expiry is enforced on access before a throttled timer runs',async t=>{
  const {device}=await network(t),{links,pcs}=await device('Rosa');
  await links.offer();
  const [row]=links.pending();
  t.mock.method(Date,'now',()=>row.expiresAt);
  assert.throws(()=>links.codeFor(row.nonce),/expired/);
  assert.deepEqual(links.pending(),[]);
  assert.equal(pcs[0].signalingState,'closed');
});

test('the keyboard targets a specific pending ID and retired code controls cannot copy canceled material',async t=>{
  const replace=(object,key,value)=>{
    const prior=Object.getOwnPropertyDescriptor(object,key);
    Object.defineProperty(object,key,{configurable:true,value});
    t.after(()=>{if(prior)Object.defineProperty(object,key,prior);else delete object[key];});
  };
  replace(globalThis,'RTCPeerConnection',Connection);
  replace(globalThis,'document',{createElement:()=>({})});
  replace(navigator,'locks',{request:async(name,options,hold)=>hold({name})});
  replace(navigator,'clipboard',{writeText:assert.fail});
  let page;
  const ctx={isPage:id=>page?.id===id,show(next){page?.onClose?.();page=next;},back(){},
    currentVisit(){const owner=page;return ()=>owner===page;}};
  const press=id=>page.items.find(item=>item.id===id).run();
  const group=await openPickupGroup(crypto.randomUUID(),'Cafe','Robin');
  t.after(async()=>{page?.onClose?.();await currentPickupGroup()?.leave();});
  openQStarGroups(ctx,()=>{});
  await press('invite');
  const copy=page.items.find(item=>item.id==='copy').run;
  assert.match(page.description,/Awaiting answer.*Expires/);
  page.back();
  await press('invite');
  page.back();
  const [a,b]=group.links.pending();
  press('pairings');
  press('pair-'+a.nonce);
  assert.equal(page.content.textContent,group.links.codeFor(a.nonce));
  press('cancel-pairing');
  assert.deepEqual(page.items.map(item=>item.id),['pair-'+b.nonce]);
  await assert.rejects(copy(),/no longer pending/);
  page.back();
  press('last');
  assert.equal(page.content.textContent,group.links.codeFor(b.nonce));
  press('cancel-pairing');
  assert(!page.items.some(item=>['pairings','last'].includes(item.id)));
});
