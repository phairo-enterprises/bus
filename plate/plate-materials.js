import {arcadeColors,courseColors,courtyardFinish,originalCourtyard,tesseractLook} from './arcade-palette.js';

// Only the exterior posts built for named cut markers share this material.
// Keep room, Workshop and serialized plate paint independent of the display.
export function finishWorldMarkers(stage,space){
  if(!originalCourtyard || !space?.plates)return;
  const cuts=new Map();
  for(const p of space.plates)if(p.supercutId && !p.workshop && p.markers?.length)cuts.set(p.id,p);
  if(!cuts.size)return;
  for(const mesh of stage.children){
    if(!mesh.name || !mesh.userData.citySource)continue;
    const cut=cuts.get(mesh.userData.plateId),paint=mesh.material;
    if(!cut || !paint?.isMeshBasicMaterial || paint.transparent || paint.opacity!==1 ||
       paint.color.getHex()!==courseColors.roomMark || !cut.markers.some(m=>m.label===mesh.name))continue;
    paint.userData.hologramTint=courseColors.roomMark;
    paint.color.setHex(courtyardFinish(arcadeColors.orange).edge);
  }
}

// Share the same finishes across panes and both renderers. Depth writing
// resumes only when the distant silhouette is fully opaque.
export function distanceGlass(solid,nearOpacity,own) {
  const levels=[];
  for(let i=0;i<8;i++){
    const pane=own(solid.clone());
    pane.opacity=nearOpacity+(1-nearOpacity)*i/8;
    pane.transparent=true;pane.depthWrite=false;
    pane.userData.nearGlassOpacity=nearOpacity;
    levels.push(pane);
  }
  levels.push(solid);
  return levels;
}

export function selectGlass(mesh,distance,inner,outer) {
  const levels=mesh.glassLod;
  const fraction=Math.min(1,Math.max(0,(distance-inner)/(outer-inner)));
  const index=distance>=outer?levels.length-1:Math.floor(fraction*(levels.length-1));
  mesh.material=levels[index];
  // The final step switches the entire vehicle to its simpler mesh.
  if(mesh.glassDistant){
    const {hull,distant}=mesh.glassDistant;
    distant.visible=index===levels.length-1;
    hull.visible=mesh.visible=!distant.visible;
  }
}

export function createCabinetGlassFinish(T,own,material) {
  const levels=new Map();
  return (pane,selected)=>{
    const color=pane.material.color.getHex(),near=material(color,'face',selected);
    if(!tesseractLook){pane.material=near;return;}
    if(!levels.has(near)){
      const solid=own(new T.MeshBasicMaterial({color}));
      levels.set(near,distanceGlass(solid,selected?.52:.44,own));
    }
    pane.glassLod=levels.get(near);pane.material=pane.glassLod[0];
  };
}

// The original arcade artifacts use unlit 10% faces and 50% wires. A shape
// outside the selection keeps half that opacity. Test against opaque scene
// depth, but let translucent surfaces behind one another retain their edges.
export function createPlateMaterials(T, own) {
  const palette = new Map();
  function material(color, role = 'face', selected = true) {
    const key = `${role}:${color}:${selected}`;
    if (!palette.has(key)) {
      const edge = role === 'line';
      const solid = tesseractLook && role === 'platform';
      const opacity = (edge ? .5 : tesseractLook ? .23 : .1) * (selected ? 1 : .5);
      const parameters = {color, transparent:true, opacity, depthTest:true, depthWrite:false};
      const value = solid ? new T.MeshLambertMaterial({color}) :
        edge ? new T.LineBasicMaterial(parameters) : new T.MeshBasicMaterial(parameters);
      palette.set(key, own(value));
    }
    return palette.get(key);
  }
  return material;
}
