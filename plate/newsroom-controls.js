import {NEWSROOM_TABLE} from './starting-district.js';
import {newsroomForecast} from './newsroom-forecast.js';
import {forecastDuration,newsroomProjection,newsroomPlaceAt,newsroomPointAt} from './newsroom-table.js';
import {plateToWorld} from './world-coordinates.js';
import {PLATE_HZ} from './plate-movement.js';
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
  if(place.remainingTicks===null)return 'Fixed landmark at '+now+'.';
  if(place.remainingTicks===0)return 'Holding at '+now+'.';
  const projected=horizonTicks?' Projected at '+locationText(place.projected.x,place.projected.z)+'.':'';
  return 'Now at '+now+'.'+projected+' Target at '+locationText(place.target.x,place.target.z)+
    ' in '+forecastDuration(place.remainingTicks)+' if the route holds.';
}

// Both the readout and the projection consume this same model sample. Opening
// the desk changes presentation only; the world continues on its own clock.
export function createNewsroomControls({readPlaces,readSupport,readFeed,refreshExamples,openOutside,doc}){
  let element=null,horizonSelect=null,placeSelect=null,details=null,summary=null,evidence=null,participation=null,basis=null;
  let selected=null,horizon=0,sample=null,sampledMap=null,nextSample=0;
  let selectedExample=null,selectedName='',point=null,rotationNotice='';
  let catalogueKey='',expanded=false,feed='local',sampledPlaces=null,housing=[];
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
    element.append(details,summary,legend);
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
    const overview=!available?(feed==='held'?'Last shared layout. Reconnect for a forecast.':'Awaiting the shared plate catalogue.'):moving.length
      ?moving.length+(moving.length===1?' plate is':' plates are')+' moving on the current routes.'
      :'All reported plates are holding position.';
    if(details.textContent!==route)details.textContent=route;
    const status=rotationNotice+overview;
    if(summary.textContent!==status)summary.textContent=status;
  }
  function view(state,time){
    if(distanceToDesk(state)>320){
      sample=null;sampledMap=null;return null;
    }
    if(sample && state.map===sampledMap && time<nextSample)return sample;
    const places=state.map.worldLayout?.places??readPlaces();
    const nextFeed=readFeed(),live=nextFeed==='local'||nextFeed==='shared';
    const ticks=expanded && live?horizon:0;
    const homes=state.map.space.housingPlates??[];
    const sameHomes=housing.length===homes.length && housing.every((p,i)=>p===homes[i]);
    const changed=!sample || state.map!==sampledMap || places!==sampledPlaces || nextFeed!==feed ||
      ticks!==sample.horizonTicks || !sameHomes || sample.places.some(p=>p.remainingTicks>0);
    nextSample=time+250;
    if(changed){
      feed=nextFeed;
      sample=newsroomForecast(state.map,{places,support:live?readSupport:undefined,horizonTicks:ticks});
      sampledMap=state.map;sampledPlaces=places;housing=[...homes];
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
