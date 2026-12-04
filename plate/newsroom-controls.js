import {NEWSROOM_TABLE} from './starting-district.js';
import {newsroomForecast} from './newsroom-forecast.js';
import {forecastDuration,newsroomProjection,newsroomPlaceAt,newsroomPointAt} from './newsroom-table.js';
import {plateToWorld} from './world-coordinates.js';
import {PLATE_HZ} from './plate-movement.js';
import {unitsPerMetre} from './community-geometry.js';
import {cataloguedCityWorks} from './outside-works-panel.js';

export const newsroomId=NEWSROOM_TABLE.id;

function distanceToDesk(state){
  if(state?.mapId!=='backup-strats' || state.map.waitRoom || !state.actor)return Infinity;
  const t=NEWSROOM_TABLE,a=state.actor;
  return Math.hypot(Math.max(0,Math.abs(a.x-t.x)-t.halfWidth),
    Math.max(0,Math.abs(a.z-t.z)-t.halfDepth),a.y-t.y);
}

export function atNewsroomTable(state){
  return distanceToDesk(state)<=45;
}

// An inspection camera stands at the front edge of the newsroom, even when
// inspection began from the far side or with an overhead camera selected.
// Only the rendered view consumes this pose. The player stays at the desk.
export function newsroomInspection(state,width,height){
  const aspect=Math.max(.1,width/Math.max(1,height));
  const newsroomFov=aspect<.85?58:46;
  const slope=Math.tan(newsroomFov*Math.PI/360);
  const narrow=width<=720;
  const projection=newsroomProjection;
  const horizontalFill=narrow?.84:.55,verticalFill=narrow?.50:.76;
  const nearEdge=Math.abs(Math.sin(projection.tilt))*projection.height/2;
  const fullDistance=nearEdge+Math.max(projection.width/(2*slope*aspect*horizontalFill),
    projection.height*Math.cos(projection.tilt)/(2*slope*verticalFill));
  // The east climb crosses the sightline beyond the room's open front.
  // Size the hologram to the display while keeping its lens inside the room.
  const distance=Math.min(132,fullDistance),newsroomScale=distance/fullDistance;
  // The controls occupy the bottom on a phone and the right on a desktop.
  // Offset the aim so the projection sits in the available part of the room.
  const heading=narrow?0:Math.atan(.19*aspect*slope);
  const actor={...state.actor,x:NEWSROOM_TABLE.x,z:NEWSROOM_TABLE.z+projection.zOffset+distance,
    y:NEWSROOM_TABLE.y-projection.centerHeight+16,
    lookX:Math.round(1024*Math.sin(heading)),lookZ:-Math.round(1024*Math.cos(heading)),
    lookPitch:narrow?-Math.atan(.33*slope):0,lookRoll:0,eyeManeuver:null};
  return {...state,actor,newsroomScale,newsroomFov};
}

const hour=60*60,day=24*hour;
const horizons=[0,.25,1,5,60,hour,day,7*day].map(seconds=>seconds*PLATE_HZ);

function locationText(x,z){
  const point=plateToWorld(x,0,z);
  return Math.abs(point.x).toFixed(1)+' m '+(point.x<0?'W':'E')+', '+
    Math.abs(point.z).toFixed(1)+' m '+(point.z<0?'N':'S');
}

function routeText(place,horizonTicks){
  const now=locationText(place.x,place.z);
  const projected=horizonTicks?' Projected at '+locationText(place.projected.x,place.projected.z)+'.':'';
  if(!place.target && projected && (place.x!==place.projected.x || place.z!==place.projected.z)){
    return 'Now at '+now+'.'+projected;
  }
  if(place.cityTectonics && !place.target)return 'Holding at '+now+'.';
  if(place.target && place.remainingTicks===null){
    return 'Now at '+now+'.'+projected+' Target at '+locationText(place.target.x,place.target.z)+'.';
  }
  if(place.remainingTicks===null)return 'Fixed landmark at '+now+'.';
  if(place.remainingTicks===0)return 'Holding at '+now+'.';
  return 'Now at '+now+'.'+projected+' Target at '+locationText(place.target.x,place.target.z)+
    ' in '+forecastDuration(place.remainingTicks)+' if the route holds.';
}

function plateReading(place,horizon){
  const body=place?.cityTectonics;
  if(!body)return '';
  const metres=span=>(span/unitsPerMetre).toFixed(1);
  const facts=[];
  if(body.genreLabel)facts.push('Genre '+body.genreLabel);
  const width=body.bounds?body.bounds.maxX-body.bounds.minX:2*body.halfWidth;
  const depth=body.bounds?body.bounds.maxZ-body.bounds.minZ:2*body.halfDepth;
  if(Number.isFinite(width) && Number.isFinite(depth)){
    facts.push('Plate span '+metres(width)+' × '+metres(depth)+' m');
  }
  if(Number.isSafeInteger(body.visits))facts.push(body.visits+' completed newsroom '+(body.visits===1?'visit':'visits'));
  if(Number.isSafeInteger(body.damage))facts.push('Damaging contacts '+body.damage);
  const future=place.projectedTectonics;
  if(horizon && Number.isSafeInteger(future?.damage) && future.damage!==body.damage){
    facts.push('Projected contacts '+future.damage+' at +'+forecastDuration(horizon));
  }
  return facts.join(' · ');
}

function readerReport(readers){
  const groups=new Map();
  for(const {phase,title} of readers){
    let action;
    if(phase==='reading')action='reading at the news desk';
    else if(phase==='returning')action='returning to the newsroom';
    else if(phase==='visiting' && title)action='travelling to '+title;
    else if(phase==='arrived' && title)action='at '+title;
    if(action)groups.set(action,(groups.get(action)??0)+1);
  }
  return [...groups].map(([action,count])=>count+' '+(count===1?'resident':'residents')+' '+action).join(' · ');
}

function tectonicKey(places){
  return JSON.stringify(places.filter(p=>p.cityTectonics).map(p=>{
    const b=p.cityTectonics;
    return [p.id,p.x,p.z,b.genreId,b.mass,b.visits,b.damage,b.halfWidth,b.halfDepth,
      b.bounds?.minX,b.bounds?.maxX,b.bounds?.minZ,b.bounds?.maxZ,b.target?.x,b.target?.z];
  }));
}

// Both the readout and the projection consume this same model sample. Opening
// the desk changes presentation only; the world continues on its own clock.
export function createNewsroomControls({readPlaces,readSupport,readFeed,readReaders,refreshExamples,openOutside,doc}){
  let element=null,horizonSelect=null,placeSelect=null,details=null,summary=null,plateFacts=null,activity=null;
  let selected=null,selectedExample=null,horizon=0,sample=null,sampledMap=null,nextSample=0;
  let evidence=null,participation=null,basis=null,selectedName='',point=null,rotationNotice='';
  let catalogueKey='',expanded=false,feed='local',sampledPlaces=null,housing=[];
  let readersKey='',physicalKey='',sharedReaderFrame=null;
  let workControls=null,workKey='';
  function field(label){
    const wrapper=doc.createElement('label'),select=doc.createElement('select');
    wrapper.className='field-label';
    wrapper.append(label,select);
    element.append(wrapper);
    return select;
  }
  function option(value,text){
    const item=doc.createElement('option');
    item.value=value;item.textContent=text;
    return item;
  }
  function build(){
    element=doc.createElement('section');
    element.className='newsroom-readout';
    horizonSelect=field('Forecast horizon');
    horizonSelect.replaceChildren(...horizons.map(ticks=>option(String(ticks),ticks?'+'+forecastDuration(ticks):'Now')));
    horizonSelect.addEventListener('change',()=>{
      horizon=Number(horizonSelect.value);nextSample=0;
    });
    placeSelect=field('City or landmark');
    placeSelect.addEventListener('change',()=>selectPlace(placeSelect.value));
    details=doc.createElement('p');summary=doc.createElement('p');
    const legend=doc.createElement('div');
    legend.className='newsroom-legend';
    for(const [key,label] of [['current','Current position'],['projected','Forecast position']]){
      const item=doc.createElement('span');
      item.className=key;item.textContent=label;legend.append(item);
    }
    plateFacts=doc.createElement('p');activity=doc.createElement('p');
    element.append(details,summary,plateFacts,activity,legend);
    evidence=doc.createElement('details');
    const heading=doc.createElement('summary');heading.textContent='Why this work is here';
    participation=doc.createElement('p');basis=doc.createElement('p');
    evidence.append(heading,participation,basis);element.append(evidence);
    if(openOutside){
      workControls=doc.createElement('div');evidence.append(workControls);
      const browse=doc.createElement('button');browse.type='button';browse.className='panel-option';
      browse.textContent='Outside works · Games and anime';
      browse.addEventListener('click',()=>openOutside(null));element.append(browse);
    }
    if(refreshExamples){
      const refresh=doc.createElement('button');refresh.type='button';refresh.textContent='Refresh work selection';
      refresh.addEventListener('click',refreshExamples);element.append(refresh);
    }
  }
  function selectPlace(id){
    if(!sample?.places.some(p=>p.id===id))return;
    selected=id;selectedExample=null;point=null;rotationNotice='';
    updateReadout();
  }
  function inspectAt({u,v}){
    if(!expanded || !sample)return;
    const id=newsroomPlaceAt(sample,selected,u,v,point);
    if(id){selectPlace(id);return;}
    const coordinate=newsroomPointAt(sample,selected,u,v,point);
    if(coordinate){
      point=coordinate;selected=null;selectedExample=null;rotationNotice='';
      updateReadout();
    }
  }
  function updateReadout(){
    const rows=sample.places;
    // Host changes can rename a city while the table stays open. Preserve the
    // selection, including keyboard focus, when a route merely advances.
    const key=JSON.stringify([!!point,rows.map(p=>[p.id,p.name])]);
    if(key!==catalogueKey){
      catalogueKey=key;rotationNotice='';
      const options=rows.map(p=>option(p.id,p.name));
      if(point)options.unshift(option('','Map coordinate'));
      placeSelect.replaceChildren(...options);
    }
    const moving=rows.filter(p=>p.remainingTicks>0);
    const tracked=selectedExample?rows.find(p=>p.exampleId===selectedExample):rows.find(p=>p.id===selected);
    if(selectedExample && !tracked)rotationNotice=selectedName+' has left the displayed selection. ';
    const place=point?null:tracked??moving[0]??rows.find(p=>p.type==='city')??rows[0];
    selected=place?.id??null;
    selectedExample=place?.exampleId??null;selectedName=place?.name??'';
    placeSelect.value=selected??'';
    const available=feed==='local' || feed==='shared';
    horizonSelect.disabled=!available;
    const route=point?'Map coordinate at '+locationText(point.x,point.z)+'.':place?(place.gameTitle?place.gameTitle+' · ':'')+
      (available?routeText(place,horizon):'Displayed at '+locationText(place.x,place.z)+'.')+
      (place.support===null?'':' · Support '+place.support+(place.exampleId?' for this berth':'')):'No locations reported.';
    evidence.hidden=!place?.exampleId;
    if(place?.exampleId){
      const countText=value=>value==null?'unknown':String(value);
      const source=sampledPlaces?.find(item=>item.id===place.id);
      const row=source?.exampleRow;
      const counts=row && 'platePoints' in row
        ? 'Plate points · '+countText(row.platePoints)+' · Resident subscriptions · '+countText(row.residentSubscribers)+
          ' · Participant subscriptions · '+countText(row.participantSubscribers)+' · Entries · '+countText(row.usage)
        : 'Distinct subscribers: '+countText(place.subscribers)+' · Entries: '+countText(place.usage);
      if(participation.textContent!==counts)participation.textContent=counts;
      const reason=place.exampleBasis??'Qualification evidence unavailable.';
      if(basis.textContent!==reason)basis.textContent=reason;
      if(workControls){
        const works=cataloguedCityWorks(source);
        const identity=JSON.stringify(works.map(work=>work.id));
        if(identity!==workKey){
          workKey=identity;
          workControls.replaceChildren(...works.map(work=>{
            const open=doc.createElement('button');open.type='button';open.className='panel-option';open.textContent='Inspect '+work.title;
            open.addEventListener('click',()=>openOutside(work.id));return open;
          }));
        }
      }
    }
    const uncertain=rows.filter(p=>p.target && p.remainingTicks===null).length;
    const routes=[];
    if(moving.length)routes.push(moving.length+(moving.length===1?' plate is':' plates are')+' moving on the current routes.');
    if(uncertain)routes.push(uncertain+(uncertain===1?' plate has':' plates have')+' a route with an uncertain arrival time.');
    const overview=available?(routes.join(' ')||'All reported plates are holding position.'):
      feed==='held'?'Last shared layout. Reconnect for a forecast.':'Awaiting the shared plate catalogue.';
    if(details.textContent!==route)details.textContent=route;
    const status=rotationNotice+overview;
    if(summary.textContent!==status)summary.textContent=status;
    const physical=available?plateReading(place,horizon):'';
    const report=readerReport(sample.readers);
    plateFacts.hidden=!physical;activity.hidden=!report;
    if(plateFacts.textContent!==physical)plateFacts.textContent=physical;
    if(activity.textContent!==report)activity.textContent=report;
  }
  function view(state,time){
    if(distanceToDesk(state)>320){
      sample=null;sampledMap=null;return null;
    }
    if(sample && state.map===sampledMap && time<nextSample){
      if(feed==='shared'&&readFeed()==='shared'&&readReaders){
        const rows=readReaders();
        if(rows!==sharedReaderFrame){
          sharedReaderFrame=rows;
          sample={...sample,readers:rows};
        }
      }
      return sample;
    }
    const places=state.map.worldLayout?.places??readPlaces();
    const nextFeed=readFeed(),live=nextFeed==='local'||nextFeed==='shared';
    const ticks=expanded && live?horizon:0;
    const homes=state.map.space.housingPlates??[];
    const sameHomes=housing.length===homes.length && housing.every((p,i)=>p===homes[i]);
    const nextPhysicalKey=tectonicKey(places);
    const readers=(live && readReaders?readReaders():null)??[];
    sharedReaderFrame=nextFeed==='shared'?readers:null;
    const nextReadersKey=JSON.stringify(readers);
    const changed=!sample || state.map!==sampledMap || places!==sampledPlaces || nextFeed!==feed ||
      ticks!==sample.horizonTicks || !sameHomes || nextPhysicalKey!==physicalKey || sample.places.some(p=>p.remainingTicks>0);
    nextSample=time+250;
    if(changed){
      feed=nextFeed;
      sample=newsroomForecast(state.map,{places,support:live?readSupport:undefined,horizonTicks:ticks});
      sampledMap=state.map;sampledPlaces=places;housing=[...homes];physicalKey=nextPhysicalKey;
    }
    if(changed || readersKey!==nextReadersKey){
      sample={...sample,readers:readers.map(r=>({...r,position:r.position?{...r.position}:null}))};
      readersKey=nextReadersKey;
    }
    if(expanded)updateReadout();
    return sample;
  }
  function open(state,time){
    if(!atNewsroomTable(state))return null;
    if(!element)build();
    expanded=true;nextSample=0;
    view(state,time);
    return element;
  }
  function close(){
    expanded=false;nextSample=0;rotationNotice='';
  }
  function selectExample(exampleId){
    if(!expanded || !exampleId)return false;
    const place=sample?.places.find(item=>item.exampleId===exampleId);
    if(!place)return false;
    selectPlace(place.id);return true;
  }
  return {open,close,view,inspectAt,selectExample,get expanded(){return expanded;},get selected(){return expanded?selected:null;},
    get point(){return expanded?point:null;}};
}
