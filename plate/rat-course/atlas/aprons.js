// Keep the rear of narrow landings on an explicit, supported apron. The
// original plates keep their old footprints and every ramp meets its old edge.
export function entryShelves(ctx){
 for(const [n,x0,x1,z0,z1] of [
  [6,-659,-138,-114,114],[24,-187,188,-359,-166],[100,-165,165,-357,-158],
  [5,-331,-151,-242,243],[82,-338,-151,-242,243],[7,-176,177,-380,-176],
  [33,-405,-225,-164,164],[46,-181,181,-418,-186],[69,-147,147,-536,-147]
 ]){
  const b=ctx.blocks.get(n),p=ctx.sites.get(b.entry),[x,y,z]=b.origin;
  const shelf=b.box('rear-apron',p.x-x+(x0+x1)/2,y-p.y,p.z-z+(z0+z1)/2,x1-x0,z1-z0,85,
   ctx.pieces.get(p.support).color,'grid-apron');
  b.apron=shelf.id;
 }
}
