import {openFoodDelivery,receiveFoodDelivery} from './dire-custody.js';

// The private carried parcel belongs to this browser tab, including after a reload.
export function createRestaurantOrders(storage){
  const key='max.sandbox.food-delivery.v1',carrier='local-player';
  let order=null,restoredAt=0;
  try{
    const saved=JSON.parse(storage?.getItem(key));
    if(saved?.kind==='physical-food' && saved.space==='simulated' && saved.carrier===carrier &&
        ['in-transit','delivered'].includes(saved.status) && Number.isSafeInteger(saved.receipt?.receivedAt)){
      order=saved;restoredAt=saved.receipt.receivedAt;
    }
  }catch{}
  function keep(next){
    order=next;restoredAt=0;
    try{storage?.setItem(key,JSON.stringify(order));}catch{}
    return next;
  }
  return {
    get current(){return order;},
    pickUp(source,destination,food,tick){
      if(order?.status==='in-transit')throw new Error('Finish the current delivery first.');
      if(!source.menu.includes(food) || source.id===destination.id)throw new Error('Choose a dish and a different restaurant.');
      const id=globalThis.crypto.randomUUID();
      return keep(openFoodDelivery({id,food,sender:source.id,recipient:destination.id,carrier,pickedUpAt:tick}));
    },
    receive(at,tick){
      if(!order)throw new Error('There is no food in transit.');
      if(!Number.isSafeInteger(tick) || tick<0)throw new Error('Invalid delivery tick.');
      // A restored parcel may be newer than the last population clock checkpoint.
      const receivedAt=Math.max(tick,restoredAt);
      return keep(receiveFoodDelivery(order,{restaurantId:at.id,carrier,food:order.payloadId,intact:true,receivedAt}));
    }
  };
}
