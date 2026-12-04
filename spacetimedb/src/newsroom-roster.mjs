import {newsroomGaugePage} from './axiom-evidence.mjs';
import {outsideNewsEdition} from '../../axiom-gauge/works-news.js';
import {readSharedCityExamples} from '../../plate/gauge-city-roster.js';
import {placeCityExamples} from '../../plate/city-example-layout.js';
import {cityTargets,cityAnchor} from '../../plate/community-drift.js';
import {worldToPlate} from '../../plate/world-coordinates.js';
import {unitsPerMetre} from '../../plate/community-geometry.js';
import {publishedCommunityExcerpt} from './community-plate.mjs';
import {expandWorkshopParts} from '../../plate/workshop-parts.js';
import {measureCityAttachments} from '../../plate/community-workshop-geometry.js';
import {workshopSources} from './workshop-source-shapes.mjs';

export function invalidateNewsroomRoster(db) {
  const row=db.worldNewsDesk?.id.find(1);
  if(row && !row.dirty)db.worldNewsDesk.id.update({...row,dirty:true});
}

function publishedWorkshops(db) {
  const games=[],parts=[];
  for(const plate of db.communityPlate?.iter()??[]){
    if(!plate.title || !JSON.parse(plate.counts).some(([,count])=>count>0))continue;
    const source=db.editorPlate.id.find(plate.id);
    if(!source)continue;
    const excerpt=publishedCommunityExcerpt(plate,source,JSON.parse(source.document));
    if(!excerpt.document?.placements.length)continue;
    games.push({id:plate.id,title:plate.title,destination:'community/'+plate.id});
    parts.push(...expandWorkshopParts(excerpt.document,{title:excerpt.title,ordinal:excerpt.ordinal,handle:excerpt.handle}));
  }
  return {games,parts};
}

export const publishedOutsideEdition=outsideNewsEdition();

export function readNewsroomRoster(db,catalog,tick,outsideEdition=publishedOutsideEdition) {
  const workshop=publishedWorkshops(db);
  const examples=readSharedCityExamples({
    call:packet=>newsroomGaugePage(db,packet),
    communityGames:workshop.games,outsideEdition,
    readAttention:ids=>new Map(ids.map(id=>{
      const row=db.cityAttention?.id.find(id);
      return [id,{subscribers:Number(row?.subscribers??0n),usage:Number(row?.usage??0n)}];
    }))
  });
  const targets=cityTargets(catalog.linkPlates,catalog.support);
  const origin=worldToPlate(0,0,0);
  const berths=['halo','gears'].map(id=>{
    const anchor=cityAnchor(catalog.cityRoutes?.[id],targets.get(id),tick);
    const x=origin.x+anchor.x,y=origin.y,z=origin.z+anchor.z;
    return {id,type:'city',x,y,z,arrival:{x,y,z:z-3.9*unitsPerMetre}};
  });
  const places=placeCityExamples(berths,examples).filter(p=>p.exampleId);
  const attachments=measureCityAttachments(workshop.parts,places,workshopSources);
  return places
    .map(({id,exampleId,type,name,x,y,z,arrival,cityProfile,exampleRouteId,exampleDestination,exampleVisits,exampleBasis,exampleScope,exampleRow})=>
      ({id,exampleId,type,name,x,y,z,arrival,cityProfile,exampleRouteId,exampleDestination,exampleVisits,exampleBasis,exampleScope,
        ...(exampleRow.members?{exampleMembers:exampleRow.members.map(({id,seriesId,series,workTitle,title})=>
          ({id,seriesId,series,workTitle,title}))}:{}),
        ...geometryFor(attachments.get(exampleId))}));
}

function geometryFor(attachment){
  if(!attachment)return {};
  const {side,boxes,geometry}=attachment;
  return {cityAttachments:{side,boxes},workshopGeometry:{side,geometry}};
}
