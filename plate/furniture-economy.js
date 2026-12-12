import {openCustody,handoffCustody,transferAssetTitle} from './dire-custody.js';
import {consumeFurnitureStep} from './furniture-movement.js';

// Local scenario values. Prices are supplied by the issuer and the parties to each sale.
export const FURNITURE_RULES=Object.freeze({startingCredits:10,dockOffset:8});
const natural=n=>Number.isSafeInteger(n) && n>=0;
const coordinate=n=>Number.isInteger(n) && Math.abs(n)<=2**25;
const point=p=>p && coordinate(p.x) && coordinate(p.z);
const same=(a,b)=>a.x===b.x && a.z===b.z;
const validId=s=>typeof s==='string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(s);
const validKind=s=>typeof s==='string' && s.trim().length>0 && s.length<=64 && !/[\u0000-\u001f\u007f]/.test(s);
const list=value=>Array.isArray(value)?value:[];
const platePoint=i=>({x:i.plateX,z:i.plateZ});

// One mobile tectonic plate belongs to each furnishing. The two positions both
// use world pixels. The item may be offset from its plate, including after a resale.
function dockFor(item,target,offset){
  const dx=target.x-item.x,dz=target.z-item.z;
  const alongX=Math.abs(dx)>=Math.abs(dz),delta=alongX?dx:dz;
  if(!delta)return null;
  // Anchor the plate beside the new home on every resale. Basing the dock
  // on the previous content offset would accumulate that offset across sales.
  const reach=Math.sign(delta)*Math.min(offset,Math.max(1,Math.abs(delta)-1));
  const sides=alongX?[[-reach,0],[reach,0],[0,-reach],[0,reach]]:
    [[0,-reach],[0,reach],[-reach,0],[reach,0]];
  for(const [sx,sz] of sides){
    const dock={x:target.x+sx,z:target.z+sz};
    if(!point(dock) || same(platePoint(item),dock))continue;
    if(item.x+dock.x-item.plateX===target.x && item.z+dock.z-item.plateZ===target.z)continue;
    return dock;
  }
  return null;
}
function standing(itemId,owner,holder){
  return openCustody({id:'furniture-'+itemId,kind:'digital-asset',space:'simulated',
    payloadId:itemId,sender:owner,owner,holder});
}
function moveCustody(record,to){
  if(record.holder===to)return record;
  return handoffCustody(record,{from:record.holder,to,payloadId:record.payloadId,intact:true,
    receivedAt:Math.min(Number.MAX_SAFE_INTEGER,(record.receipt?.receivedAt??0)+1)});
}
function restoreCustody(row){
  const record=standing(row.id,row.ownerId,row.holderId);
  const previous=row.custody,receipt=previous?.receipt;
  if(validId(previous?.sender))record.sender=previous.sender;
  if(receipt?.id===record.id && receipt.payloadId===row.id && receipt.kind===record.kind &&
      receipt.space===record.space && receipt.intact===true && validId(receipt.from) &&
      receipt.to===record.holder && natural(receipt.receivedAt))record.receipt={id:record.id,kind:record.kind,
    space:record.space,from:receipt.from,to:receipt.to,payloadId:record.payloadId,intact:true,receivedAt:receipt.receivedAt};
  return record;
}
function expose(item){
  // The builder and save reader normalize the only nested records. Keep
  // every public read detached even while a carrier moves a furnishing.
  const {custody,delivery}=item;
  return {...item,
    custody:{...custody,receipt:custody.receipt && {...custody.receipt}},
    delivery:delivery && {...delivery,dock:{...delivery.dock}},
    ownerId:custody.owner,holderId:custody.holder};
}

export function createFurnitureEconomy(saved,overrides={}){
  const rules=Object.freeze({
    startingCredits:natural(overrides?.startingCredits)?overrides.startingCredits:FURNITURE_RULES.startingCredits,
    dockOffset:coordinate(overrides?.dockOffset) && overrides.dockOffset>0?overrides.dockOffset:FURNITURE_RULES.dockOffset
  });
  const data=saved?.version===1?saved:{},accounts=new Map(),items=new Map(),plates=new Set();
  let edition=natural(data.edition) && data.edition>0?data.edition:1;
  let treasury=natural(data.treasury)?data.treasury:0,sales=natural(data.sales)?data.sales:0,lastSale=null;

  function available(actorId){
    const account=accounts.get(actorId);
    if(!account)return 0;
    let balance=account.credits;
    for(const item of items.values())if(item.delivery?.buyerId===actorId)balance-=item.delivery.price;
    return balance;
  }
  function validOrder(item,order){
    return point(order) && accounts.has(order.buyerId) && order.buyerId!==item.custody.owner &&
      accounts.has(order.carrierId) && natural(order.price) && order.price<=available(order.buyerId);
  }
  for(const row of list(data.accounts)){
    if(!validId(row?.id) || accounts.has(row.id) || !natural(row.credits))continue;
    const license=natural(row.license) && row.license<=edition?row.license:0;
    accounts.set(row.id,{id:row.id,credits:row.credits,license});
  }
  for(const row of list(data.items)){
    if(!validId(row?.id) || items.has(row.id) || !validId(row.plateId) || plates.has(row.plateId) ||
        !validKind(row.kind) || !accounts.has(row.ownerId) || !accounts.has(row.holderId) ||
        !point(row) || !point(platePoint(row)) || !natural(row.edition) || !row.edition || row.edition>edition)continue;
    const item={id:row.id,plateId:row.plateId,kind:row.kind,edition:row.edition,x:row.x,z:row.z,
      plateX:row.plateX,plateZ:row.plateZ,sales:natural(row.sales)?row.sales:0,custody:restoreCustody(row),delivery:null};
    const d=row.delivery;
    if(validOrder(item,d) && point(d.dock) && d.carrierId===row.holderId &&
        typeof d.plateMoved==='boolean' && typeof d.furnitureMoved==='boolean' &&
        (!d.furnitureMoved || (d.plateMoved && same(platePoint(item),d.dock)))){
      item.delivery={buyerId:d.buyerId,carrierId:d.carrierId,price:d.price,x:d.x,z:d.z,
        dock:{x:d.dock.x,z:d.dock.z},plateMoved:d.plateMoved,furnitureMoved:d.furnitureMoved};
    }
    items.set(item.id,item);plates.add(item.plateId);
  }
  const sale=data.lastSale;
  if(sales && items.has(sale?.itemId) && [sale.from,sale.to,sale.carrierId].every(id=>accounts.has(id)) &&
      natural(sale.price) && natural(sale.edition) && sale.edition>0 && sale.edition<=edition)
    lastSale={itemId:sale.itemId,from:sale.from,to:sale.to,carrierId:sale.carrierId,price:sale.price,edition:sale.edition};

  return {
    rules,get edition(){return edition;},
    snapshot(){return {version:1,edition,treasury,sales,lastSale:lastSale && {...lastSale},
      accounts:Array.from(accounts.values(),a=>({...a})),items:Array.from(items.values(),expose)};},
    item(id){return items.has(id)?expose(items.get(id)):null;},
    account(id){return accounts.has(id)?{...accounts.get(id)}:null;},
    available,
    isSecondhand(id){const item=items.get(id);return !!item && item.edition<edition;},
    enroll(id,credits=rules.startingCredits){
      if(!validId(id) || !natural(credits))return false;
      if(!accounts.has(id))accounts.set(id,{id,credits,license:0});
      return true;
    },
    issue(){
      if(!natural(edition+1))return false;
      edition++;return true;
    },
    license(id,price=0){
      const account=accounts.get(id);
      if(!account || !natural(price))return false;
      if(account.license===edition)return true;
      if(price>available(id) || !natural(treasury+price))return false;
      account.credits-=price;treasury+=price;account.license=edition;
      return true;
    },
    build(ownerId,spec){
      if(accounts.get(ownerId)?.license!==edition || !validId(spec?.id) || items.has(spec.id) ||
          !validId(spec.plateId) || plates.has(spec.plateId) || !validKind(spec.kind) || !point(spec))return false;
      items.set(spec.id,{id:spec.id,plateId:spec.plateId,kind:spec.kind.trim(),edition,x:spec.x,z:spec.z,
        plateX:spec.x,plateZ:spec.z,sales:0,custody:standing(spec.id,ownerId,ownerId),delivery:null});
      plates.add(spec.plateId);return true;
    },
    entrust(id,ownerId,holderId){
      const item=items.get(id);
      if(!item || item.custody.owner!==ownerId || item.delivery || !accounts.has(holderId))return false;
      item.custody=moveCustody(item.custody,holderId);return true;
    },
    // Owners can edit content coordinates freely. A pending physical delivery
    // must be cancelled before editing, so polygon edits cannot settle a sale.
    editContents(id,ownerId,position){
      const item=items.get(id);
      if(!item || item.delivery || item.custody.owner!==ownerId || !point(position))return false;
      item.x=position.x;item.z=position.z;return true;
    },
    order(id,ownerId,proposal){
      const item=items.get(id);
      if(!item || item.delivery || item.custody.owner!==ownerId || !validOrder(item,proposal))return false;
      const {buyerId,carrierId,price,x,z}=proposal,dock=dockFor(item,proposal,rules.dockOffset);
      if(!dock)return false;
      item.custody=moveCustody(item.custody,carrierId);
      item.delivery={buyerId,carrierId,price,x,z,dock,plateMoved:false,furnitureMoved:false};
      return true;
    },
    cancel(id,ownerId){
      const item=items.get(id);
      if(!item?.delivery || item.custody.owner!==ownerId)return false;
      item.delivery=null;return true;
    },
    haul(id,carrierId,leg,from,to,step){
      const item=items.get(id),d=item?.delivery;
      if(!d || d.carrierId!==carrierId || item.custody.holder!==carrierId ||
          !point(from) || !point(to) || same(from,to))return false;
      const plate=leg==='plate';
      if(plate){
        if(d.furnitureMoved || !same(platePoint(item),from))return false;
      }else if(leg!=='furniture' || !d.plateMoved || !same(platePoint(item),d.dock) || !same(item,from))return false;
      const x=plate?item.x+(to.x-from.x):to.x,z=plate?item.z+(to.z-from.z):to.z;
      if(!coordinate(x) || !coordinate(z) || !consumeFurnitureStep(step,{itemId:id,carrierId,leg,from,to}))return false;
      if(plate){item.plateX=to.x;item.plateZ=to.z;d.plateMoved=true;}
      else d.furnitureMoved=true;
      item.x=x;item.z=z;return true;
    },
    settle(id){
      const item=items.get(id),d=item?.delivery;
      if(!d || !d.plateMoved || !d.furnitureMoved || !same(platePoint(item),d.dock) || !same(item,d))return false;
      const seller=accounts.get(item.custody.owner),buyer=accounts.get(d.buyerId);
      if(buyer.credits<d.price || !natural(seller.credits+d.price) || !natural(sales+1) || !natural(item.sales+1))return false;
      const delivered=moveCustody(item.custody,buyer.id);
      item.custody=transferAssetTitle(delivered,{from:seller.id,to:buyer.id});
      buyer.credits-=d.price;seller.credits+=d.price;
      lastSale={itemId:id,from:seller.id,to:buyer.id,carrierId:d.carrierId,price:d.price,edition};
      sales++;item.sales++;item.delivery=null;return true;
    }
  };
}
