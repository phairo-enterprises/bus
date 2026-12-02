const assert=require('node:assert/strict');

module.exports=async function verifyNearbyPeers(browser,host) {
  const contexts=await Promise.all([browser.newContext(),browser.newContext()]);
  try {
    const [a,b]=await Promise.all(contexts.map(async(context,i)=>{
      const p=await context.newPage();await p.goto(host+'/plate/plate-display.js');
      await p.evaluate(async name=>{
        const {createWorldOnline}=await import('/plate/world-online.js');
        const {createWorldSessionPanel}=await import('/plate/world-session-panel.js');
        window.here={x:510,y:0,z:710};window.last=null;
        const net=window.net=createWorldOnline({readPose:()=>window.here,onFrame:f=>{window.last=f;}});
        const state=await net.join(name,window.here);
        if(['error','local'].includes(state.mode))throw Error(state.message);
        document.body.replaceChildren();
        const dialog=document.createElement('dialog');document.body.append(dialog);
        dialog.append(createWorldSessionPanel({status:net.state,audit:net.audit,action:net.action,
          get frame(){return window.last;},get courtyardPose(){return net.courtyardPose;},peerSession:net.nearby}));
        dialog.showModal();
      },i?'Pavo':'Lynx');
      await p.waitForFunction(()=>net.state().mode==='live',null,{timeout:15000});
      return p;
    }));
    const wait=(page,fn)=>page.waitForFunction(fn,null,{timeout:20000});
    await a.getByRole('button',{name:'Whisper with Pavo',exact:true}).click();
    await b.getByRole('button',{name:/Accept Lynx.*whisper/i}).click();
    await wait(a,()=>net.nearby.state().open);await wait(b,()=>net.nearby.state().open);
    await a.getByLabel('Private whisper').fill('Meet at the gate');await a.getByRole('button',{name:'Send whisper',exact:true}).click();
    await wait(b,()=>net.nearby.state().lastWhisper==='Meet at the gate');
    await b.evaluate(()=>{window.here={...here,x:here.x+1};});
    await wait(a,()=>!net.nearby.state().open);
    await wait(a,()=>!net.nearby.state().peers.some(p=>p.kinds.includes('whisper')));
    await Promise.all([a,b].map(p=>p.evaluate(()=>net.action('enterRace'))));
    await a.getByRole('button',{name:/Invite to peer race.*Pavo/}).click();
    await b.getByRole('button',{name:/Accept Lynx.*Rat Race contact/i}).click();
    await wait(a,()=>net.nearby.state().open);
    await wait(b,()=>net.nearby.state().open);
    // An unauthenticated spectator watches the same two real host seats from the public read procedure.
    const reading=a.waitForRequest(request=>new URL(request.url()).pathname.endsWith('/call/world_spectate'));
    const broadcast=await a.evaluate(async()=>{
      const {createSpacetimeWorld}=await import('/plate/spacetime-world.js');
      return createSpacetimeWorld(window).spectate();
    });
    assert.equal((await reading).headers().authorization,undefined);
    assert.deepEqual(broadcast.racers.map(r=>r.name).sort(),['Lynx','Pavo']);
    assert.deepEqual(broadcast.racers.map(r=>r.rank),[1,2]);
    assert.deepEqual(broadcast.landmarks.finish,{x:0,z:12000});
    const {x:ownX}=await a.evaluate(()=>net.nearby.position().local);
    const {x:otherX}=await b.evaluate(()=>net.nearby.position().local);
    await a.evaluate(dir=>net.input({x:dir,z:0,jump:false}),Math.sign(otherX-ownX));
    await wait(a,()=>net.nearby.state().race?.hits>0);
    await wait(b,()=>net.nearby.state().race?.hits>0);
    for(const p of [a,b]) {
      const result=await p.evaluate(async()=>{
        const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('backup-strats-peer-replays',1);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
        const records=await new Promise((resolve,reject)=>{const q=db.transaction('epochs').objectStore('epochs').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
        db.close();const {replayPeerEpoch}=await import('/plate/peer-race.js');
        const confirmed=records.some(r=>r.proof.contacts.length && JSON.stringify(r.proof)===JSON.stringify(replayPeerEpoch(r)));
        const {readNetworkReceipts}=await import('/plate/network-receipts.js');
        const meter=await readNetworkReceipts(window,{limit:300});
        return {confirmed,measured:meter.rows.some(r=>r.transport==='p2p'&&(r.requestBytes>0||r.responseBytes>0)),
          privateFrame:!Object.hasOwn(window.last,'nearbyPeers')};
      });
      assert.deepEqual(result,{confirmed:true,measured:true,privateFrame:true});
    }
    await Promise.all([a,b].map(p=>p.evaluate(()=>net.leave())));
    console.log('Verified private exact-coordinate whisper, two consenting Rat Race browsers, bilateral contact replay and actual peer traffic receipts.');
  }catch(error){
    for(const c of contexts)for(const p of c.pages())console.error('Peer browser status',await p.evaluate(()=>{
      const s=window.net?.nearby.state();return s&&{note:s.note,phase:s.links.map(l=>[l.kind,l.phase]),open:s.open,
        confirmed:s.race?.confirmed,hits:s.race?.hits};
    }).catch(()=>null));
    throw error;
  }finally{await Promise.all(contexts.map(c=>c.close()));}
};
