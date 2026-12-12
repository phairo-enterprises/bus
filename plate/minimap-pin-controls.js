import {PIN_REACH_MIN, pinReachLimit} from './pin-range.js';
import {downloadScene} from '../world/scene-snapshots.js';

export function acceptPinSet({store,mapId,packet,show,back,currentMap,done}){
  const revision=store.revision;
  function apply(choice){
    if(currentMap()!==mapId)throw Error('Open pins on '+mapId+'.');
    if(store.revision!==revision)throw Error('Pins changed. Reopen the pin set.');
    const result=store.importSet(mapId,packet,choice);
    if(result.committed)return done(result.unchanged?'Pin set already installed':'Imported pins and display angle');
    show({id:'minimap-pin-conflict',title:'Pin conflicts · '+result.conflicts.length,
      description:'Same ID, different pin · '+result.conflicts.join(', ')+'. Both choices import new pins and the display angle.',
      back,items:[
        {id:'keep',label:'Keep conflicting local pins',run:()=>apply('keep')},
        {id:'replace',label:'Replace conflicting pins',run:()=>apply('replace')},
        {id:'cancel',label:'Cancel import',run:back}
      ]});
  }
  apply();
}

// All pages use the existing command keyboard. Source headings and display angle are independent.
export function openMinimapPinControls({store,pose,show,back,onError,isActive=()=>true}){
  const start=pose(),mapId=start.mapId,turn=Math.PI/12,pageSize=8;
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
        acceptPinSet({store,mapId,packet:JSON.parse(text),show,back:()=>open(),
          currentMap:()=>pose().mapId,done:message=>{note=message;open();}});
      }catch(error){if(current())onError(error.message);}
    };
    input.click();
  }
  function location(){
    const current=pose();
    if(current.mapId!==mapId)throw new Error('Open pins on the current map.');
    return {position:current.position,yaw:current.yaw,pitch:current.pitch,roll:current.roll};
  }
  function item(id,label,action,properties={}){
    return {id,label,...properties,run:()=>{
      try{action();}catch(error){onError(error.message);}
    }};
  }
  function open(target=null,editing=false){
    const owner=++visit;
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
          const adjust=()=>show({id:'minimap-pin-position-'+pin.id,title:'Position · '+pin.name,back:()=>open(pin.id),
            items:directions.map(([axis,sign,label])=>item(label.toLowerCase(),label,()=>{
              const current=store.forMap(mapId).find(p=>p.id===pin.id);
              if(!current)throw new Error('Pin no longer exists.');
              store.update(mapId,pin.id,{position:{...current.position,[axis]:current.position[axis]+step*sign}});
              adjust();
            }))});
          adjust();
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
      show({id:'minimap-pin-'+pin.id,title:pin.name,back:()=>open(null,true),items,
        description:[pin.enabled?'On':'Off',directional?'Directional':'360°',
          'Reach '+Math.round(Math.min(reachLimit,pin.reach)),[point.x,point.y,point.z].map(Math.round).join(', ')].join(' · ')});
      return;
    }
    if(!editing){
      for(const [type,label] of [['directional','Place directional pin'],['point','Place 360° pin']]){
        items.push(item('place-'+type,label,()=>{const pin=store.create(mapId,{...location(),type});offset=Math.floor((store.forMap(mapId).length-1)/pageSize)*pageSize;open(pin.id);}));
      }
      items.push(item('edit','Edit pins',()=>open(null,true),{disabled:!pins.length}));
      items.push(item('rotate-left','Rotate map left',()=>{store.setAngle(mapId,store.angle(mapId)-turn);open();}),
        item('rotate-right','Rotate map right',()=>{store.setAngle(mapId,store.angle(mapId)+turn);open();}));
      items.push(item('export-set','Export map pins',()=>{
        location();
        downloadScene(JSON.stringify(store.exportSet(mapId)),'max-pins-'+mapId+'.json');
      }),item('import-set','Import map pins',importFile));
    }
    for(const pin of pins.slice(offset,offset+pageSize)){
      const key='pin-'+pin.id;
      items.push(editing?item(key,pin.name,()=>open(pin.id)):
        item(key,pin.name+' · '+(pin.enabled?'On':'Off'),()=>{store.update(mapId,pin.id,{enabled:!pin.enabled});open();},{pressed:pin.enabled}));
    }
    if(offset>0)items.push(item('previous','Previous pins',()=>{offset-=pageSize;open(null,editing);}));
    if(offset+pageSize<pins.length)items.push(item('next','Next pins',()=>{offset+=pageSize;open(null,editing);}));
    show({id:editing?'minimap-pins-edit':'minimap-pins',title:editing?'Edit pins':'Minimap pins',items,
      description:note,onClose:()=>{if(visit===owner)visit++;},back:editing?()=>open():back});
  }
  open();
}
