import {PIN_REACH_MIN, pinReachLimit} from './pin-range.js';
import {downloadScene} from '../world/scene-snapshots.js';

export function acceptPinSet({store,mapId,packet,show,back,currentMap,done,isActive=()=>true}){
  // Bind each decision to the incoming data and the map that was reviewed.
  // Other maps share the renderer's revision counter but do not conflict here.
  const source=structuredClone(packet),before=JSON.stringify(store.exportSet(mapId));
  let open=true;
  function cancel(){
    if(!open || !isActive())return;
    open=false;return back();
  }
  function apply(choice){
    if(!open || !isActive())return;
    if(currentMap()!==mapId)throw Error('Open pins on '+mapId+'.');
    if(choice && JSON.stringify(store.exportSet(mapId))!==before)throw Error('Pins changed. Reopen the pin set.');
    const result=store.importSet(mapId,source,choice);
    if(result.committed){
      open=false;return done(result.unchanged?'Pin set already installed':'Imported pins and display angle');
    }
    show({id:'minimap-pin-conflict',title:'Pin conflicts · '+result.conflicts.length,
      description:'Same ID, different pin · '+result.conflicts.join(', ')+'. Both choices import new pins and the display angle.',
      back:cancel,onClose:()=>{open=false;},items:[
        {id:'keep',label:'Keep conflicting local pins',run:()=>apply('keep')},
        {id:'replace',label:'Replace conflicting pins',run:()=>apply('replace')},
        {id:'cancel',label:'Cancel import',run:cancel}
      ]});
  }
  apply();
}

const turn=Math.PI/12;

// Pin editing and deliberately bound shortcuts rotate only the display angle.
export function minimapRotationCommands(store,currentMap,changed){
  function rotate(delta){
    const mapId=currentMap();
    store.setAngle(mapId,store.angle(mapId)+delta);
    changed?.();
  }
  return [
    {id:'rotate-left',label:'Rotate map left',run:()=>rotate(-turn)},
    {id:'rotate-right',label:'Rotate map right',run:()=>rotate(turn)}
  ];
}

// All pages use the existing command keyboard. Source headings and display angle are independent.
export function openMinimapPinControls({store,pose,show,back,onError,isActive=()=>true,readOnly=false}){
  const start=pose(),mapId=start.mapId,pageSize=8;
  const layout=start.map?.worldLayout?.signature,room=start.map?.room?.signature;
  let offset=0,visit=0,request=0,note='';
  function importFile(){
    const owner=visit,serial=++request;
    const current=()=>visit===owner && serial===request && isActive();
    const input=document.createElement('input');
    input.type='file';input.accept='.json,application/json';
    input.onchange=async()=>{
      try{
        const file=input.files[0];
        if(!file || !current())return;
        if(file.size>8*1024*1024)throw Error('Choose a pin set up to 8 MiB.');
        const text=await file.text();
        if(!current())return;
        acceptPinSet({store,mapId,packet:JSON.parse(text),show:present,isActive,back:()=>open(),
          currentMap:()=>checkedPose().mapId,done:message=>{note=message;open();}});
      }catch(error){if(current())onError(error.message);}
    };
    input.click();
  }
  function checkedPose(){
    const current=pose();
    if(current.mapId!==mapId || current.map!==start.map || current.map?.worldLayout?.signature!==layout ||
       current.map?.room?.signature!==room)throw Error('Open pins on the current map.');
    return current;
  }
  function location(){
    const current=checkedPose();
    return {position:current.position,yaw:current.yaw,pitch:current.pitch,roll:current.roll};
  }
  function checkPin(pin){
    const current=store.forMap(mapId).find(p=>p.id===pin.id);
    if(current!==pin && JSON.stringify(current)!==JSON.stringify(pin))throw Error('Pin changed. Reopen pins.');
  }
  function present(page,pin){
    const owner=++visit,current=()=>owner===visit && isActive();
    const guard=run=>()=>{
      if(!current())return;
      try{
        checkedPose();
        if(pin)checkPin(pin);
        return run();
      }catch(error){onError(error.message);}
    };
    show({...page,items:page.items.map(item=>({...item,run:guard(item.run)})),
      back:page.back && (()=>{if(current())return page.back();}),
      onClose(){if(visit===owner)visit++;page.onClose?.();}});
  }
  function item(id,label,run,properties={}){return {id,label,...properties,run};}
  function open(target=null,editing=false){
    const pins=store.forMap(mapId);
    offset=Math.min(offset,Math.max(0,(Math.ceil(pins.length/pageSize)-1)*pageSize));
    const pin=pins.find(value=>value.id===target);
    const items=[];
    if(pin){
      const change=patch=>{store.update(mapId,pin.id,patch);open(pin.id);};
      const reachLimit=pinReachLimit(start.map);
      const directional=pin.type==='directional';
      items.push(
        item('toggle',pin.enabled?'Disable pin':'Enable pin',()=>change({enabled:!pin.enabled})),
        item('move','Move to player',()=>change({position:location().position})),
        item('position','Adjust position',()=>{
          const step=PIN_REACH_MIN;
          const directions=[['x',-1,'West'],['x',1,'East'],['y',1,'Raise'],['y',-1,'Lower'],['z',-1,'North'],['z',1,'South']];
          const adjust=current=>present({id:'minimap-pin-position-'+pin.id,title:'Position · '+pin.name,back:()=>open(pin.id),
            items:directions.map(([axis,sign,label])=>item(label.toLowerCase(),label,()=>{
              const position={...current.position,[axis]:current.position[axis]+step*sign};
              adjust(store.update(mapId,pin.id,{position}));
            }))},current);
          adjust(pin);
        }),
        item('replace','Replace with current viewpoint',()=>change(location())),
        item('type',directional?'Use 360° view':'Use directional view',()=>change({type:directional?'point':'directional'})),
        item('smaller','Shorter reach',()=>change({reach:Math.max(PIN_REACH_MIN,pin.reach/2)}),{disabled:pin.reach<=PIN_REACH_MIN}),
        item('larger','Longer reach',()=>change({reach:Math.min(reachLimit,pin.reach*2)}),{disabled:pin.reach>=reachLimit})
      );
      if(directional)items.push(
        item('left','Turn pin left',()=>change({yaw:pin.yaw-turn})),
        item('right','Turn pin right',()=>change({yaw:pin.yaw+turn})),
        item('aim','Aim with player',()=>{const {yaw,pitch,roll}=location();change({yaw,pitch,roll});})
      );
      items.push(item('delete','Delete pin',()=>{store.remove(mapId,pin.id);open(null,true);}));
      const point=pin.position;
      if(readOnly){
        const description=[pin.enabled?'On':'Off',directional?'Directional':'360°','Reach '+pin.reach,
          'X Y Z '+[point.x,point.y,point.z].join(' '),'Yaw, pitch, roll '+[pin.yaw,pin.pitch,pin.roll].join(' ')].join(' · ');
        return present({id:'minimap-pin-'+pin.id,title:pin.name,back:()=>open(null,true),description,
          items:[item('return','Back to saved pins',()=>open(null,true))]},pin);
      }
      present({id:'minimap-pin-'+pin.id,title:pin.name,back:()=>open(null,true),items,
        description:[pin.enabled?'On':'Off',directional?'Directional':'360°',
          'Reach '+Math.round(Math.min(reachLimit,pin.reach)),[point.x,point.y,point.z].map(Math.round).join(', ')].join(' · ')},pin);
      return;
    }
    if(!editing){
      for(const [type,label] of [['directional','Place directional pin'],['point','Place 360° pin']]){
        items.push(item('place-'+type,label,()=>{const pin=store.create(mapId,{...location(),type});offset=Math.floor((store.forMap(mapId).length-1)/pageSize)*pageSize;open(pin.id);}));
      }
      items.push(item('edit','Edit pins',()=>open(null,true),{disabled:!pins.length}));
      items.push(...minimapRotationCommands(store,()=>mapId,open));
      items.push(item('export-set','Export map pins',()=>{
        location();
        downloadScene(JSON.stringify(store.exportSet(mapId)),'max-pins-'+mapId+'.json');
      }),item('import-set','Import map pins',importFile));
    }
    for(const pin of pins.slice(offset,offset+pageSize)){
      const key='pin-'+pin.id;
      items.push(editing?item(key,pin.name,()=>open(pin.id)):
        item(key,pin.name+' · '+(pin.enabled?'On':'Off'),()=>{checkPin(pin);store.update(mapId,pin.id,{enabled:!pin.enabled});open();},{pressed:pin.enabled}));
    }
    if(offset>0)items.push(item('previous','Previous pins',()=>{offset-=pageSize;open(null,editing);}));
    if(offset+pageSize<pins.length)items.push(item('next','Next pins',()=>{offset+=pageSize;open(null,editing);}));
    present({id:editing?'minimap-pins-edit':'minimap-pins',title:readOnly?'Saved pins':editing?'Edit pins':'Minimap pins',items,
      description:readOnly?mapId+' · '+pins.length+' pins · Angle '+store.angle(mapId)+' radians':note,
      back:editing&&!readOnly?()=>open():back});
  }
  open(null,readOnly);
}
