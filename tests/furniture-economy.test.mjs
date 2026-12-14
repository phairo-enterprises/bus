import {recordedRunner} from '../plate/archived-runner.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFurnitureEconomy} from '../plate/furniture-economy.js';
import {openCustody,handoffCustody,transferAssetTitle} from '../plate/dire-custody.js';
import {compileMovement,MOVEMENT_COMPONENTS,PLATE_SCALE,spawnPlateBody} from '../plate/plate-movement.js';
import {moveFurniture,stepFurnitureCarrier} from '../plate/furniture-movement.js';

const chair={id:'chair',plateId:'chair-foundation',kind:'Chair',x:0,z:0};
const order={buyerId:'buyer',carrierId:'mover',x:0,z:24,price:6};
function shop(){
  const economy=createFurnitureEconomy();
  for(const id of ['builder','buyer','mover'])economy.enroll(id);
  return economy;
}

test('a grant or paid license enables building in its edition; old pieces become secondhand',()=>{
  const e=shop();
  assert.equal(e.build('builder',chair),false);
  assert.equal(e.license('builder',3),true);
  assert.equal(e.license('builder',3),true);
  assert.equal(e.account('builder').credits,7);
  assert.equal(e.build('builder',chair),true);
  assert.equal(e.build('builder',{...chair,id:'another'}),false);
  assert.equal(e.isSecondhand(chair.id),false);
  assert.equal(e.issue(),true);
  assert.equal(e.isSecondhand(chair.id),true);
  assert.equal(e.build('builder',{...chair,id:'table',plateId:'table-base'}),false);
  assert.equal(e.license('builder'),true);
  assert.equal(e.build('builder',{...chair,id:'table',kind:'Table',plateId:'table-base'}),true);
  assert.equal(e.snapshot().treasury,3);
  assert.equal(e.editContents(chair.id,'buyer',{x:120,z:15}),false);
  assert.equal(e.editContents(chair.id,'builder',{x:120,z:15}),true);
  assert.deepEqual([e.item(chair.id).x,e.item(chair.id).plateX],[120,0]);
  const snapshot=e.snapshot();snapshot.items[0].holderId='changed';
  assert.equal(e.item(chair.id).holderId,'builder');
});

test('standing digital custody can be self-held, entrusted, or returned without transferring title',()=>{
  const held=openCustody({id:'document',kind:'digital-asset',space:'simulated',payloadId:'design',sender:'author'});
  assert.equal(held.owner,held.holder);
  const event={from:'author',to:'keeper',payloadId:'design',intact:true,receivedAt:1};
  const entrusted=handoffCustody(held,event);
  assert.equal(entrusted.owner,'author');assert.equal(entrusted.holder,'keeper');
  assert.equal(handoffCustody(entrusted,event),entrusted);
  assert.throws(()=>handoffCustody(entrusted,{...event,to:'visitor'}),/current holder/);
  assert.throws(()=>transferAssetTitle(entrusted,{from:'keeper',to:'keeper'}),/asset owner/);
  const returned=handoffCustody(entrusted,{...event,from:'keeper',to:'author',receivedAt:2});
  assert.equal(returned.holder,returned.owner);
  assert.equal(transferAssetTitle(entrusted,{from:'author',to:'keeper'}).owner,'keeper');
});

test('a reserved buyer pays only after both physical legs; reopening and resale retain the asset',()=>{
  let e=shop();e.license('builder');e.build('builder',chair);
  assert.ok(e.entrust(chair.id,'builder','mover'));
  assert.equal(e.item(chair.id).ownerId,'builder');
  assert.ok(e.order(chair.id,'builder',order));
  assert.equal(e.available('buyer'),4);
  assert.equal(e.license('buyer',5),false);
  assert.equal(e.editContents(chair.id,'builder',order),false);
  assert.equal(e.haul(chair.id,'mover','plate',chair,order,{}),false);
  assert.equal(e.settle(chair.id),false);
  const slab={id:'yard',minX:-150,maxX:150,minZ:-150,maxZ:150,floor:100,thickness:10};
  const map={platforms:[],space:{plates:[slab],floor:100,spawnZ:0,radius:4,solids:[]}};
  const body=spawnPlateBody(0,100,map),plan=recordedRunner;
  function walk(input){
    const step=stepFurnitureCarrier(body,input,plan,map,150*PLATE_SCALE,false,null);
    return moveFurniture(e,chair.id,'mover',step);
  }
  while(e.item(chair.id).plateZ!==16)assert.ok(walk({backward:true}));
  assert.equal(e.settle(chair.id),false);
  const before=e.snapshot();e=createFurnitureEconomy(JSON.parse(JSON.stringify(before)));
  assert.deepEqual(e.snapshot(),before);
  while(e.item(chair.id).z!==24)assert.ok(walk({backward:true}));
  assert.ok(e.settle(chair.id));
  assert.equal(e.settle(chair.id),false);
  assert.equal(e.item(chair.id).holderId,'buyer');assert.equal(e.item(chair.id).ownerId,'buyer');
  assert.equal(e.account('buyer').credits,4);assert.equal(e.account('builder').credits,16);
  e.issue();
  assert.ok(e.order(chair.id,'buyer',{...order,buyerId:'builder',z:0,price:2}));
  assert.equal(e.item(chair.id).delivery.dock.z,8);
  for(let tick=0;tick<40 && e.item(chair.id).delivery;tick++){
    walk({forward:true});e.settle(chair.id);
  }
  assert.equal(e.item(chair.id).ownerId,'builder');assert.equal(e.item(chair.id).sales,2);
  assert.ok(e.isSecondhand(chair.id));assert.equal(e.account('buyer').credits,6);
  assert.deepEqual(createFurnitureEconomy(e.snapshot()).snapshot(),e.snapshot());
  // Repeat physical sales in the same direction. Plate-to-payload distance
  // remains bounded and neither leg vanishes when an old offset matches a dock.
  for(const [n,target] of [30,60,90].entries()){
    const seller=n%2?'buyer':'builder',buyer=n%2?'builder':'buyer';
    assert.ok(e.order(chair.id,seller,{...order,buyerId:buyer,z:target,price:0}));
    const dock=e.item(chair.id).delivery.dock;
    assert.ok(Math.max(Math.abs(dock.x),Math.abs(dock.z-target))<=e.rules.dockOffset);
    for(let tick=0;tick<80 && e.item(chair.id).delivery;tick++){
      const item=e.item(chair.id),hauling=item.plateX!==dock.x || item.plateZ!==dock.z;
      const dz=hauling?dock.z-item.plateZ:target-item.z;
      walk({forward:dz<0,backward:dz>0});e.settle(chair.id);
    }
    assert.equal(e.item(chair.id).ownerId,buyer);
  }
});

test('cancelling releases the reservation and malformed saved rows leave valid furniture intact',()=>{
  const e=shop();e.license('builder');e.build('builder',chair);
  assert.ok(e.order(chair.id,'builder',order));assert.equal(e.cancel(chair.id,'buyer'),false);
  assert.ok(e.cancel(chair.id,'builder'));assert.equal(e.available('buyer'),10);
  assert.equal(e.item(chair.id).holderId,'mover');
  const snapshot=e.snapshot();
  snapshot.items.push(null,{...snapshot.items[0],id:'duplicate-base'},{...snapshot.items[0],id:'unsupported',plateId:'x',x:NaN});
  snapshot.items[0].delivery={...order,dock:null};
  snapshot.accounts.push(null,{id:'invalid',credits:-1,license:1});
  assert.deepEqual(createFurnitureEconomy(snapshot).snapshot(),e.snapshot());
  const custom=createFurnitureEconomy(null,{startingCredits:23,dockOffset:3});
  custom.enroll('a');custom.enroll('b');custom.license('a');custom.build('a',chair);
  assert.equal(custom.account('a').credits,23);
  assert.ok(custom.order('chair','a',{buyerId:'b',carrierId:'a',x:15,z:0,price:20}));
  assert.deepEqual(custom.item('chair').delivery.dock,{x:12,z:0});
});

test('item and household reads keep receipts, custody, destinations and docks detached through reload',()=>{
  const original=shop();
  assert.ok(original.license('builder'));
  assert.ok(original.build('builder',chair));
  const standing=original.item(chair.id);
  assert.equal(standing.delivery,null);
  assert.equal(standing.custody.receipt,null);
  assert.ok(original.order(chair.id,'builder',order));
  assert.equal(standing.custody.holder,'builder');
  const bytes=JSON.stringify(original.snapshot());
  const restored=createFurnitureEconomy(JSON.parse(bytes));
  for(const economy of [original,restored]){
    const current=economy.item(chair.id);
    const saved=economy.snapshot().items[0];
    assert.deepEqual(saved,current);
    assert.equal(saved.custody.receipt.from,'builder');
    assert.equal(saved.custody.receipt.to,'mover');
    for(const copy of [current,saved]){
      copy.x=500;copy.ownerId='stranger';
      copy.custody.holder='stranger';copy.custody.receipt.to='stranger';
      copy.delivery.buyerId='stranger';copy.delivery.price=0;copy.delivery.dock.z=500;
      assert.equal(JSON.stringify(economy.snapshot()),bytes);
      assert.equal(economy.available('buyer'),4);
      assert.equal(economy.item(chair.id).custody.holder,'mover');
      assert.equal(economy.item(chair.id).delivery.dock.z,16);
    }
    const earlier=economy.item(chair.id);
    assert.ok(economy.cancel(chair.id,'builder'));
    assert.ok(economy.entrust(chair.id,'builder','buyer'));
    assert.equal(earlier.delivery.price,6);
    assert.equal(earlier.custody.receipt.to,'mover');
    assert.equal(economy.item(chair.id).delivery,null);
    assert.equal(economy.item(chair.id).custody.receipt.to,'buyer');
  }
});
