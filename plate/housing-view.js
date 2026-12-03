import {furnitureRoute} from './furniture-movement.js';

const player='local-player';
const names={chair:'Chair',table:'Table',bench:'Bench',bed:'Bed',cabinet:'Cabinet'};
function element(tag,text=''){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
function selectIn(section,title){
  const label=element('label',title),select=element('select');
  select.setAttribute('aria-label',title);
  label.append(select);section.append(label);return select;
}
function setChoices(select,rows){
  if(rows.length===select.options.length && rows.every(([value,text],i)=>
    value===select.options[i].value && text===select.options[i].text))return;
  const prev=select.value;
  select.replaceChildren(...rows.map(([value,label])=>new Option(label,value)));
  if(rows.some(([value])=>value===prev))select.value=prev;
}
function numberIn(section,title,value){
  const label=element('label',title),input=element('input');
  input.setAttribute('aria-label',title);
  input.type='number';input.min='0';input.step='1';input.value=String(value);
  label.append(input);section.append(label);return input;
}
function amount(field){
  const value=field.valueAsNumber;
  if(!Number.isSafeInteger(value)||value<0)throw Error('Enter a whole number of credits, zero or greater.');
  return value;
}
const position=(x,z)=>Math.round(x)+', '+Math.round(z);
const labelFor=id=>id===player?'Local player':String(id).replace(/^sandbox-/,'');
function requireAction(result,reason){
  if(!result)throw Error(reason);
}

export function housingPanel(housing,{actor,close}){
  const panel=element('section');panel.className='plate-workshop';
  const status=element('p');status.setAttribute('role','status');
  function section(title){
    const section=element('fieldset');section.append(element('legend',title));panel.append(section);return section;
  }
  function button(section,title,action){
    const b=element('button',title);b.type='button';b.className='panel-option';section.append(b);
    b.onclick=()=>{
      try{const message=action();if(message)status.textContent=message;}
      catch(error){status.textContent=error.message;}
      render();
    };
    return b;
  }
  const household=section('Household');
  const stateText=element('p');household.append(stateText);
  const residents=selectIn(household,'Resident'),residentDetail=element('p');household.append(residentDetail);
  const home=section('Housing plate'),homeDetail=element('p');home.append(homeDetail);
  const claim=button(home,'Claim housing plate',()=>{
    requireAction(housing.claimHome(player),'A housing site is unavailable on this plate.');return 'Housing plate created.';
  });
  const subscribeLabel=element('label','Whole plate subscription'),subscribeTarget=element('input');
  subscribeTarget.type='text';subscribeTarget.maxLength=64;subscribeTarget.placeholder='Plate, resource or cause';
  subscribeLabel.append(subscribeTarget);home.append(subscribeLabel);
  const self=button(home,'Subscribe to own plate',()=>{
    requireAction(housing.subscribe(player,ownHome.id),'Subscription could not be saved.');return 'Whole plate subscribed to itself.';
  });
  const subscribe=button(home,'Subscribe whole plate',()=>{
    if(!subscribeTarget.value.trim())throw Error('Enter a plate, resource or cause.');
    requireAction(housing.subscribe(player,subscribeTarget.value.trim()),'Subscription could not be saved.');return 'Whole plate subscription saved.';
  });
  const workshop=section('Furniture workshop'),licenseText=element('p');workshop.append(licenseText);
  const price=numberIn(workshop,'License price (0 grants a license)',0);
  const license=button(workshop,'Acquire current license',()=>{
    const fee=amount(price);
    requireAction(housing.transact(e=>e.enroll(player) && e.license(player,fee)),'License price exceeds available credits.');
    return 'Current furniture license acquired.';
  });
  const nextIssue=button(workshop,'Issue next edition',()=>{
    requireAction(housing.transact(e=>e.issue()),'License edition could not be issued.');
    return 'New license edition issued. Earlier pieces are secondhand.';
  });
  const kind=selectIn(workshop,'Furniture design');setChoices(kind,Object.entries(names));
  const build=button(workshop,'Build beside character',()=>{
    const body=actor(),id=globalThis.crypto.randomUUID();
    requireAction(housing.transact(e=>e.build(player,{id,plateId:'furniture-'+id,kind:names[kind.value],x:Math.round(body.x),z:Math.round(body.z)})),
      'A current license and a valid build position are required.');
    render();pieces.value=id;
    return names[kind.value]+' built on a furniture plate.';
  });
  const goods=section('Furniture & Dire Custody'),pieces=selectIn(goods,'Piece'),pieceDetail=element('p');
  goods.append(pieceDetail);
  const custodian=selectIn(goods,'Holder');
  const entrust=button(goods,'Set custody',()=>{
    requireAction(housing.transact(e=>e.entrust(pieces.value,player,custodian.value)),'This custody change is unavailable.');
    return 'Furniture custody recorded.';
  });
  const relocate=button(goods,'Move contents to character',()=>{
    const body=actor();
    requireAction(housing.transact(e=>e.editContents(pieces.value,player,{x:Math.round(body.x),z:Math.round(body.z)})),
      'A piece can be repositioned between orders.');
    return 'Contents repositioned. Furniture plate stays at its existing coordinates.';
  });
  const delivery=section('Physical delivery'),buyer=selectIn(delivery,'Buyer and destination'),salePrice=numberIn(delivery,'Sale price in credits',1);
  const start=button(delivery,'Start delivery',()=>{
    const target=homes.find(h=>h.ownerId===buyer.value);
    if(!target)throw Error('Select a buyer with a housing plate.');
    const price=amount(salePrice);
    const carrier=housing.view().furniture.find(i=>i.id===pieces.value)?.holderId;
    requireAction(housing.transact(e=>e.order(pieces.value,player,{buyerId:target.ownerId,carrierId:carrier,
      x:target.x,z:target.z,price})), 'Delivery unavailable. Check the buyer’s balance, piece position and destination.');
    return carrier===player?'Order accepted. Walk the furniture plate to the marked dock.':'Order assigned to '+labelFor(carrier)+'.';
  });
  const routeText=element('p');delivery.append(routeText);
  const back=button(delivery,'Return to movement',()=>{close();});
  const settle=button(delivery,'Complete sale',()=>{
    requireAction(housing.transact(e=>e.settle(pieces.value)),'The plate and furniture must both reach the buyer.');
    return 'Buyer received the furniture. Sale completed.';
  });
  const cancel=button(delivery,'Cancel delivery',()=>{
    requireAction(housing.transact(e=>e.cancel(pieces.value,player)),'This order cannot be canceled.');
    return 'Delivery canceled.';
  });
  panel.append(status);
  let homes=[],ownHome;
  function render(){
    const v=housing.view(),economy=v.economy;
    const residentsList=v.residents,items=v.furniture,accounts=economy?.accounts??[];
    homes=v.homes;ownHome=homes.find(h=>h.ownerId===player);
    const writable=v.writable && !v.frozen,owner=accounts.find(a=>a.id===player);
    const where=v.frozen?'Frozen during online play':writable?'Local demo running':'Local demo read-only';
    stateText.textContent=where+' · '+homes.length+' homes · '+(v.deliveries??0)+' deliveries'+(v.storageStatus?' / '+v.storageStatus:'');
    setChoices(residents,residentsList.map(r=>[r.id,labelFor(r.id)]));
    const r=residentsList.find(r=>r.id===residents.value),h=homes.find(h=>h.id===r?.homeId);
    residentDetail.textContent=r?[r.activity,'Home at '+position(h?.x??r.x,h?.z??r.z),r.deliveries+' deliveries'].filter(Boolean).join(' · '):'Courtyard households appear when the local world opens.';
    homeDetail.textContent=ownHome?'Home at '+position(ownHome.x,ownHome.z)+' · Supports '+(ownHome.subscriptionId===ownHome.id?'own plate':ownHome.subscriptionId):'A local housing plate can subscribe to a resource, cause or another plate.';
    claim.disabled=!writable || !!ownHome;subscribe.disabled=self.disabled=!writable || !ownHome;
    const edition=economy?.edition;
    licenseText.textContent=edition?'Edition '+edition+' · '+(owner?.credits??0)+' credits · '+(owner?.license===edition?'Current license':owner?.license?'Previous license':'No license'):'Waiting for the local world.';
    license.disabled=!writable || !edition || owner?.license===edition;price.disabled=license.disabled;
    nextIssue.disabled=!writable || !edition;
    build.disabled=!writable || !owner || owner.license!==edition;
    setChoices(pieces,items.map(item=>[item.id,item.kind+' · '+labelFor(item.ownerId)+' · '+(item.edition<edition?'secondhand':'edition '+item.edition)]));
    const item=items.find(i=>i.id===pieces.value);
    pieceDetail.textContent=item?'Owner '+labelFor(item.ownerId)+' · Holder '+labelFor(item.holderId)+' · Piece at '+position(item.x,item.z):'Build a licensed piece to begin.';
    setChoices(custodian,accounts.map(a=>[a.id,labelFor(a.id)]));
    const owned=!!item && item.ownerId===player;
    entrust.disabled=!writable || !owned || !!item.delivery || custodian.value===item.holderId;
    relocate.disabled=!writable || !owned || !!item.delivery;
    setChoices(buyer,homes.filter(h=>h.ownerId!==player).map(h=>[h.ownerId,labelFor(h.ownerId)+' · '+position(h.x,h.z)+' · '+(accounts.find(a=>a.id===h.ownerId)?.credits??0)+' credits']));
    const current=items.find(i=>i.delivery?.carrierId===player),route=furnitureRoute(current);
    const holderBusy=item && items.some(i=>i.delivery?.carrierId===item.holderId);
    start.disabled=!writable || !owned || !!item.delivery || !!holderBusy || !buyer.value;
    routeText.textContent=route?'Walk alongside the '+route.leg+' from '+position(route.from.x,route.from.z)+' to '+position(route.target.x,route.target.z)+'. Character at '+position(actor().x,actor().z)+'.':
      current?'Furniture reached the buyer. The sale can now settle.':
      item?.delivery?'Carrier '+labelFor(item.delivery.carrierId)+' · Buyer '+labelFor(item.delivery.buyerId)+' · '+item.delivery.price+' credits.':
      owned && item.holderId!==player?labelFor(item.holderId)+(holderBusy?' is finishing an earlier delivery.':' will deliver the piece from custody.'):'Deliver the supporting plate to the dock, then push the piece into the buyer’s home.';
    settle.disabled=!writable || !current || current.id!==item?.id || !!route;back.hidden=!current;
    cancel.hidden=!item?.delivery || !owned;cancel.disabled=!writable;
  }
  panel.addEventListener('change',render);render();
  function refresh(){
    if(!panel.isConnected || panel.closest('dialog')?.open===false)return;
    render();setTimeout(refresh,1000);
  }
  setTimeout(refresh,1000);
  return panel;
}
