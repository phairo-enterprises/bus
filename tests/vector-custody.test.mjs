import test from 'node:test';
import assert from 'node:assert/strict';
import {createTraversal,sampleTraversal} from '../plate/vector-traversal.js';
import {openCustody,handoffCustody,openFoodDelivery,receiveFoodDelivery,surveyPaymentReceipt} from '../plate/dire-custody.js';

test('a closed route retains its dwell, mode changes, and integer samples on both sides of a waypoint',()=>{
  const route=createTraversal({space:'simulated',mover:'B0015',mode:'run',
    points:[{x:0,z:0},{x:5,z:-5,mode:'wait'},{x:5,z:-5,mode:'walk'},{x:0,z:0}]});
  assert.deepEqual(route.legs.map(leg=>leg.mode),['run','wait','walk']);
  assert.deepEqual(sampleTraversal(route,2,12),{x:2,y:0,z:-2});
  assert.deepEqual(sampleTraversal(route,6,12),{x:5,y:0,z:-5});
  assert.deepEqual(sampleTraversal(route,10,12),{x:3,y:0,z:-3});
  assert.deepEqual(sampleTraversal(route,24,12),{x:0,y:0,z:0});
  assert.throws(()=>createTraversal({space:'simulated',mover:'B0015',mode:'run',points:[{x:0.5,z:0}]}),/coordinates/);
});

test('physical observations preserve unspecified elevation, timestamps and the authored coordinate frame',()=>{
  const route=createTraversal({space:'physical',mover:'cat',mode:'walk',frame:'local ENU',unit:'m',
    points:[{x:0.5,z:1.25,time:400},{x:1.5,y:9,z:2.25,time:750}]});
  assert.equal(route.frame,'local ENU');
  assert.equal(route.unit,'m');
  assert.equal(Object.hasOwn(route.points[0],'y'),false);
  assert.equal(route.points[1].time,750);
  assert.equal(route.legs[0].dy,null);
  assert.deepEqual(sampleTraversal(route,1,2),{x:1,y:null,z:1.75});
  const single=createTraversal({...route,points:[route.points[0]]});
  assert.deepEqual(sampleTraversal(single,20,20),{x:0.5,y:null,z:1.25});
});

test('a meal requires the right holder, restaurant, content, condition and time; a retry keeps its receipt',()=>{
  const pickup=openFoodDelivery({id:'meal-3',food:'stew',sender:'halo',recipient:'gears',carrier:'player',pickedUpAt:12});
  const claim={restaurantId:'gears',carrier:'player',food:'stew',intact:true,receivedAt:20};
  assert.throws(()=>receiveFoodDelivery(pickup,{...claim,restaurantId:'player',carrier:'halo'}),/another restaurant/);
  for(const [field,value] of [['restaurantId','elsewhere'],['carrier','another'],['food','rice'],['intact',false],['receivedAt',11]]){
    assert.throws(()=>receiveFoodDelivery(pickup,{...claim,[field]:value}));
    assert.equal(pickup.status,'in-transit');
  }
  const delivered=receiveFoodDelivery(pickup,claim);
  assert.equal(delivered.holder,'gears');
  assert.equal(delivered.receipt.space,'simulated');
  assert.equal(delivered.receipt.kind,'physical-food');
  assert.equal(delivered.pickupReceipt.to,'player');
  assert.equal(receiveFoodDelivery(delivered,{...claim,receivedAt:21}),delivered);
  const restored=JSON.parse(JSON.stringify(delivered));
  assert.equal(receiveFoodDelivery(restored,{...claim,receivedAt:25}),restored);
});

test('a digital payment receipt checks value and unit and cannot acknowledge food',()=>{
  const open=openCustody({id:'job',space:'simulated',kind:'digital-money',payloadId:'payment',
    sender:'B0012',recipient:'B0099',amount:1,unit:'sandbox credit'});
  const claim={from:'B0012',to:'B0099',payloadId:'payment',intact:true,receivedAt:7,amount:1,unit:'sandbox credit'};
  assert.throws(()=>handoffCustody(open,{...claim,amount:2}),/amount and unit/);
  assert.throws(()=>handoffCustody(open,{...claim,unit:'other'}),/amount and unit/);
  const delivered=surveyPaymentReceipt({epoch:7,buyer:'B0012',seller:'B0099'});
  assert.equal(delivered.receipt.amount,1);
  assert.equal(delivered.receipt.to,'B0099');
  assert.equal(delivered.status,'delivered');
  assert.throws(()=>receiveFoodDelivery(delivered,{}),/food delivery/);
});
