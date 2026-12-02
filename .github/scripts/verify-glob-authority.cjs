const assert=require('node:assert/strict');

// An automated traversal can prove every contact. It must never receive
// human credit or spend any funded unit on that evidence alone.
module.exports=async function verifyGlobAuthority(browser,host){
  const context=await browser.newContext();
  try{
    const page=await context.newPage();
    await page.goto(host+'/',{waitUntil:'domcontentloaded'});
    const data=await page.evaluate(async()=>{
      const {createSpacetimeWorld}=await import('/plate/spacetime-world.js');
      const {readNetworkReceipts}=await import('/plate/network-receipts.js');
      const api=createSpacetimeWorld(window);
      const seat=await api.join('Replay Audit',{x:0,y:0,z:0}),runId=crypto.randomUUID();
      try{
        const before=await api.globEconomy(seat.token);
        await api.beginGlobRun(seat.token,runId,'safeside-jungle');
        // This route enters the northern fern bank, returns to the clearing and collects all nine Globs.
        const runs=[[2,1,209],[64,1,90],[128,1,222],[0,1,21],[2,1,303],[5,1,1],[1,1,325],[5,1,1],[1,1,103],
          [2,1,242],[6,1,1],[2,1,165],[6,1,1],[2,1,87],[6,1,1],[2,1,102],[6,1,1],[2,1,76],[6,1,1],[2,1,90],[6,1,1],[2,1,64],[6,1,1],[2,1,74]];
        const proof={physicsRevision:3,startTick:0,abilities:{groundJump:false,groundDash:false,airJump:false,airDash:false},runs};
        const receipt=await api.completeGlobRun(seat.token,runId,proof);
        const retry=await api.completeGlobRun(seat.token,runId,proof);
        const unenrolledClaim=await api.collectGlobSet(seat.token,receipt.completionId);
        const after=await api.globEconomy(seat.token);
        const db='http://127.0.0.1:3180/v1/database/backup-strats-world';
        const token=localStorage.getItem('max.spacetime.identity.v1:'+db+':replay audit');
        if(!token)throw new Error('Missing local acceptance identity.');
        const forbidden=[];
        for(const name of ['world_glob_record_funding','world_glob_attest_play']){
          const response=await fetch(db+'/call/'+name,{method:'POST',
            headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(['{}'])});
          if(!response.ok)throw new Error('Authorization check transport failed: '+response.status);
          forbidden.push(JSON.parse(await response.json()).status);
        }
        // The map worker records each startup download in this same ledger.
        // The identity receipt can be several pages behind the submitted run.
        let cursor,login=false,submission=false;
        do {
          const page=await readNetworkReceipts(window,{before:cursor,limit:100});
          for(const row of page.rows){
            if(row.transport!=='spacetimedb' || row.outcome!=='ok' || !(row.responseBytes>0))continue;
            if(row.operation==='identity')login=true;
            if(row.operation==='world_glob_inputs' && row.requestBytes>0)submission=true;
          }
          cursor=page.nextBefore;
        } while(cursor && !(login && submission));
        return {before,after,receipt,retry,unenrolledClaim,forbidden,login,submission};
      }finally{await api.leave(seat.token);}
    });
    assert.equal(data.receipt.total,9);
    assert.equal(data.receipt.found,9);
    assert.equal(data.receipt.steps,'2182');
    assert.equal(data.receipt.startingAbilitiesCorroborated,true);
    assert.equal(data.receipt.proof,'server_replayed');
    assert.equal(data.receipt.humanProof,'pending');
    assert.equal(data.receipt.minedUnits,'0');
    assert.deepEqual(data.receipt,data.retry);
    assert.deepEqual(data.receipt,data.unenrolledClaim);
    assert.equal(BigInt(data.after.completedSets),BigInt(data.before.completedSets)+1n);
    assert.equal(data.after.balance,data.before.balance);
    assert.equal(data.after.unminedFundedUnits,data.before.unminedFundedUnits);
    assert.deepEqual(data.forbidden,[403,403]);
    assert.ok(data.login,'Missing measured identity response');
    assert.ok(data.submission,'Missing measured replay submission');
  }finally{await context.close();}
};
