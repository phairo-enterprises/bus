import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {createPlateGame} from '../plate/plate-runtime.js';
import {worldToPlate,plateToWorld} from '../plate/world-coordinates.js';
import {createLocalPortalWalk,createPortalOverlay} from '../plate/portal-panel.js';
import {starterPoint,hubSlot,crossesAperture} from '../plate/digital-portals.js';
import {portalCommand,stepPortalNetwork,portalFrame} from '../spacetimedb/src/portal-service.mjs';
import {worldCurrencyBalance} from '../spacetimedb/src/creator-currency.mjs';
import {createWorldSeat,applyWorldCommand} from '../spacetimedb/src/world/authority.mjs';
import {syncWorld} from '../spacetimedb/src/world-service.mjs';

function table(key,indexes=[]){
  const rows=new Map();
  const result={iter:()=>rows.values(),insert:r=>rows.set(r[key],r),[key]:{find:k=>rows.get(k),update:r=>rows.set(r[key],r)}};
  for(const index of indexes)result[index]={filter:k=>[...rows.values()].filter(r=>r[index]===k)};
  return result;
}
function fixture(){
  const db={worldSeat:table('id'),worldAdmission:table('sessionKey'),worldCatalog:table('id'),worldLink:table('ordinal'),portalPlayer:table('owner'),
    portalGate:table('id',['owner','cell']),portalLink:table('id',['owner']),portalVisitor:table('id'),
    currencyObjective:table('id'),currencyWallet:table('id'),currencyReceipt:table('id')};
  let serial=0n,now=1000;
  function admit(owner){
    const session=randomUUID(),id=(++serial).toString(16).padStart(16,'0');
    db.worldAdmission.insert({sessionKey:owner+'/'+session,serial});
    const row={id,profileKey:owner+'/'+owner,body:JSON.stringify(createWorldSeat(id,owner,now,{x:0,y:0,z:0}))};
    db.worldSeat.insert(row);
    const tx={db,timestamp:{microsSinceUnixEpoch:1000000n},sender:{toHexString:()=>owner}};
    const seat=()=>JSON.parse(db.worldSeat.id.find(id).body);
    function save(s){db.worldSeat.id.update({...row,body:JSON.stringify(s)});}
    function send(op,fields={}){
      tx.timestamp.microsSinceUnixEpoch=BigInt(now)*1000n;
      return portalCommand(tx,session,JSON.stringify({op,revision:JSON.parse(db.portalPlayer.owner.find(owner)?.state??'{}').revision??0,...fields}));
    }
    function moveTo(p){const s=seat();Object.assign(s.actor,p);save(s);}
    function through(g,verified=true){
      const s=seat(),realm=s.portalRealm||'world';
      const before={x:g.x,y:g.y,z:g.z-100,room:'world',warp:s.warp,realm};
      Object.assign(s.actor,{x:g.x,y:g.y,z:g.z+100});s.lastSeq++;
      stepPortalNetwork(db,s,owner,before,++now,verified);
      save(s);return s;
    }
    function input(command){
      now+=200;
      const packet={seq:seat().lastSeq+1,x:0,z:0,jump:false,action:'',...command};
      const result=syncWorld(db,owner,now,session,JSON.stringify(packet),'','');
      assert.equal(result.accepted,packet.seq,result.error);return result.frame;
    }
    return {owner,seat,moveTo,send,through,input};
  }
  return {db,admit};
}
test('the Point trial follows the scene on resize and stays above the map band',()=>{
  const path=[],labels=[];
  const ctx={clearRect(){path.length=labels.length=0;},beginPath(){},moveTo(x,y){path.push([x,y]);},
    lineTo(x,y){path.push([x,y]);},fill(){},stroke(){},strokeText(){},fillText(...args){labels.push(args);}};
  const overlay={style:{},setAttribute(){},getContext:()=>ctx,clientWidth:1280,clientHeight:720};
  const root={ownerDocument:{createElement:()=>overlay},append(){}};
  const scene={clientWidth:1280,clientHeight:645,width:2560,height:1290};
  const draw=createPortalOverlay(root,scene);
  const project=p=>{
    const {x,y}=plateToWorld(p.x,p.y-48,p.z);
    return {x:.5+(x+6.9)/5,y:.5+(1.05-y)*.4};
  };
  for(const h of [645,684,720]){
    scene.clientHeight=h;
    draw([starterPoint],project,true);
    assert.deepEqual([overlay.width,overlay.height],[1280,h]);
    assert.doesNotMatch(overlay.style.cssText,/height:\s*100%/);
    assert.equal(path.length,21);
    assert.ok(Math.abs(Math.max(...path.map(p=>p[1]))-.968*h)<1e-6);
    assert.equal(labels[0][0],starterPoint.label);
    assert.ok(Math.abs(labels[0][2]-(.032*h-4))<1e-6);
  }
  draw([starterPoint],()=>null,true);
  assert.equal(path.length,0);
  draw([starterPoint],project,false);
  assert.equal(overlay.hidden,true);
});
test('an empty gate layer skips repeated clears and keeps the current scene dimensions',()=>{
  const visibility=[],clears=[];
  let fills=0,hidden=false;
  const ctx={clearRect(...bounds){clears.push(bounds);},beginPath(){},moveTo(){},lineTo(){},fill(){fills++;},stroke(){}};
  const overlay={style:{},setAttribute(){},getContext:()=>ctx,get hidden(){return hidden;},set hidden(v){visibility.push(v);hidden=v;}};
  const root={ownerDocument:{createElement:()=>overlay},append(){}};
  const scene={clientWidth:480,clientHeight:671};
  const draw=createPortalOverlay(root,scene);
  const point=()=>({x:.4,y:.65}),miss=()=>null;
  const gates=[starterPoint];
  draw([],point,true);draw(gates,miss,true);
  assert.equal(fills,0);assert.deepEqual(clears,[]);
  assert.deepEqual([overlay.width,overlay.height],[480,671]);
  draw(gates,point,true);draw(gates,point,true);
  assert.equal(fills,2);assert.deepEqual(clears,[[0,0,480,671]]);
  draw(gates,point,false);draw(gates,point,false);
  assert.deepEqual(visibility,[true]);
  scene.clientHeight=0;draw(gates,miss,true);
  assert.equal(overlay.height,0);
  scene.clientHeight=732;draw(gates,miss,true);draw(gates,miss,true);
  assert.deepEqual(clears,[[0,0,480,671],[0,0,480,732]]);
  assert.deepEqual(visibility,[true,false]);
  let calls=0;
  draw(gates,()=>++calls===18?null:point(),true);
  assert.equal(calls,18);assert.equal(fills,2);
  draw([],point,true);
  assert.equal(clears.length,2);
  draw(gates,point,true);draw([],point,true);draw([],point,true);
  assert.equal(clears.length,3);assert.equal(fills,3);
});
test('the private cabinet court traverses both physical mouths with ordinary fixed-point walking',()=>{
  const game=createPlateGame(null);game.start({mode:'play'});
  const messages=[],step=createLocalPortalWalk(game,m=>messages.push(m));
  game.placeActor(worldToPlate(-12.6,0,-8),{arrival:true});
  for(const [n,key] of ['backward','forward'].entries()){
    step(game.getState());game.press(key);
    for(let i=0;i<360 && messages.length===n;i++){game.step();step(game.getState());}
    game.press(key,false);assert.equal(messages.length,n+1);
    const {x,y,z}=game.getState().actor,p=plateToWorld(x,y,z);
    assert.ok(Math.abs(p.x-(n?-12.6:-8.2))<.001);
    assert.ok(Math.abs(p.z-(n?-8.5:-4.25))<.001);
  }
  assert.equal(hubSlot(12),null);
  assert.equal(new Set(Array.from({length:12},(_,i)=>JSON.stringify(hubSlot(i)))).size,12);
  assert.equal(crossesAperture({...starterPoint,z:-999999},starterPoint,starterPoint),false);
});
test('host walking uses accepted control inputs while ignoring supplied coordinates',()=>{
  const seat=createWorldSeat('1','Racer',0,{x:0,y:0,z:0});
  seat.portalControl=true;
  const send=(seq,z,at,pose)=>applyWorldCommand(seat,{seq,x:0,z,jump:false,action:'',...(pose?{pose}:{})},at);
  assert.ok(send(1,1,100));assert.ok(send(2,1,200));
  assert.ok(seat.actor.z>0);
  assert.ok(send(3,0,201,{x:999999,y:0,z:999999}));assert.equal(seat.actor.x,0);
});
test('world sync operates the architect threshold and automatically verifies a walking approach before giving credit',()=>{
  const {admit}=fixture(),visitor=admit('visitor'),passer=admit('passer'),walker=admit('walker');
  const at=(x,z)=>({x,y:0,z});
  visitor.input({pose:at(-12600,-7600)});
  const crossed=visitor.input({pose:at(-12600,-7300)});
  assert.equal(crossed.portals.cross.id,'architect-gate');assert.equal(crossed.actor.x,hubSlot(0).x);
  passer.moveTo(at(starterPoint.x,starterPoint.z-80));
  passer.input({pose:at(starterPoint.x,starterPoint.z+80)});
  assert.equal(passer.send('list').view.player.trial,false);
  walker.moveTo(at(starterPoint.x,starterPoint.z-3200));
  assert.equal(walker.input({pose:at(starterPoint.x,starterPoint.z-400)}).portals.control,true);
  assert.equal(walker.send('list').view.player.trial,false);
  for(let i=0;i<8 && !walker.send('list').view.player.trial;i++)walker.input({z:1});
  assert.equal(walker.send('list').view.player.trial,true);
});
test('distinct visitors unlock a two-point race, pay for a digital berth, and retain an exit after revocation',()=>{
  const {db,admit}=fixture(),owner=admit('maker'),guest=admit('alpha'),second=admit('beta'),third=admit('gamma');
  assert.equal(owner.send('point',{label:'A'}).status,400);
  owner.through(starterPoint,false);assert.equal(owner.send('list').view.player.trial,false);
  owner.through(starterPoint);owner.moveTo({x:2000,y:0,z:0});
  const a=owner.send('point',{label:'A'}).view.points.find(p=>p.label==='A').id;
  const ga=()=>JSON.parse(db.portalGate.id.find(a).state);
  owner.through(ga());guest.through(ga(),false);
  assert.equal(owner.send('list').view.player.pointUses,0);
  guest.through(ga());guest.through(ga());second.through(ga());
  assert.equal(owner.send('list').view.player.pointUses,2);
  owner.moveTo({x:8000,y:0,z:0});
  const b=owner.send('point',{label:'B'}).view.points.find(p=>p.label==='B').id;
  const gb=()=>JSON.parse(db.portalGate.id.find(b).state);
  const l=owner.send('link',{a,b,label:'A to B'}).view.links[0].id;
  assert.equal(owner.send('digital',{id:l}).status,400);
  for(const visitor of [guest,second]){
    assert.ok(visitor.send('race',{id:l}).view.race);
    visitor.through(ga());visitor.through(gb());
    assert.ok(visitor.send('list').view.result.milliseconds>0);
  }
  assert.equal(owner.send('list').view.player.linkUses,2);
  assert.ok(owner.send('digital',{id:l}).view.links[0].digital);
  assert.equal(worldCurrencyBalance(db,owner.owner,'portal.link.use'),0n);
  assert.equal(owner.send('list').view.player.linkUses,2);
  const home=guest.through(ga());assert.equal(home.portalRealm,owner.owner);
  const berth=portalFrame(db,home,guest.owner).gates.find(g=>g.kind==='digital');
  assert.ok(berth);assert.equal(berth.x,hubSlot(0).x);
  owner.send('access',{id:l,open:false});
  assert.equal(third.through(ga()).portalRealm,undefined);
  assert.equal(guest.through(berth).portalRealm,'world');
  owner.send('access',{id:l,open:false,member:second.owner});
  assert.ok(second.send('race',{id:l,requireDigital:true}).view.race);
  assert.equal(second.through(ga()).portalRealm,owner.owner);
  second.through(berth);second.through(gb());
  assert.equal(second.send('list').view.result.requiredDigital,true);
});
