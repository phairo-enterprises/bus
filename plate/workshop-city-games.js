// A review may name an unpublished practice game only when its document owns a
// mounted floor. Shared entrants come exclusively from the host's placed excerpts.
export function reviewableWorkshopGames(map,documents,scope){
  if(scope==='device'){
    const mounted=new Set((map?.space?.plates??[]).map(slab=>slab.workshop).filter(Boolean));
    return documents.filter(doc=>mounted.has(doc.id)).map(doc=>({
      id:doc.id,title:doc.name,destination:'workshop/'+encodeURIComponent(doc.id),sourceScope:'device'
    }));
  }
  if(scope!=='shared')return [];
  const games=new Map();
  for(const part of map?.worldLayout?.workshopParts??[]){
    if(!part.community?.title || !part.plateId?.startsWith('community/') || games.has(part.plateId))continue;
    games.set(part.plateId,{id:part.plateId.slice('community/'.length),title:part.community.title,
      destination:part.plateId,sourceScope:'shared'});
  }
  return [...games.values()];
}
