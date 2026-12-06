import {bounceDirection,completeLightNeighborhood,nearestBounceInk} from '../plate/bounce-lighting.js';
import {BOUNCE_REACH,lightRevision} from '../plate/light-revision.js';
import {addLightVote,lightInk} from '../plate/light-votes.js';
import {plateContains,plateFloorAt,supportBelow} from '../plate/tectonic-plates.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {getArcadeLook} from '../plate/arcade-look.js';

// In a locally served Arcade page, import this module and call
// surveyStandaloneDemo(document.createElement('canvas')). The returned rows
// contain each pass's readback as well as the final renderable palette ink.
export async function surveyStandaloneDemo(canvas,{readTerrainTile}={}){
  if(getArcadeLook()!=='tesseract')throw Error('Select the default Backup Strats Tesseract color scheme before baking.');
  const game=createPlateGame(null,{readTerrainTile}),view=createPlateRenderer(canvas);
  if(!view){game.destroy();throw Error('The lighting survey requires the WebGL renderer.');}
  try{
    game.start({mode:'demo',mapId:'backup-strats'});
    for(let attempt=0;attempt<240;attempt++){
      game.step(1);
      const state=game.getState(),space=state.map.space;
      // The shared track mesh can cast into several plates at once. Each
      // existing demo receiver still owns its individually addressed light tile.
      const plates=space.plates.filter(p=>p.minX<1050 && p.maxX>70 && p.minZ<800 && p.maxZ>-350 && !p.id.startsWith('tile-') && !p.nookTrack);
      if(plates.length && plates.every(p=>completeLightNeighborhood(p,space))){
        return view.draw(state,{surveyLighting:(T,renderer,map,stage)=>bakeDemoLighting(T,renderer,map,stage,plates.map(p=>p.id))});
      }
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw Error('Terrain around the demo courtyard did not finish loading.');
  }finally{view.destroy();game.destroy();}
}

// An offline bake of the actual demo stage. Each target pixel represents a
// receiver quadrant and a hemisphere direction. Each instanced triangle can
// submit one point at its hit distance; depth testing selects the first hit.
// Splitting even and odd directions distributes both passes over the hemisphere.
const vertexShader=`
  attribute vec3 rayDirection, a, b, c;
  attribute vec2 rayPixel, paintSide;
  varying float ink;
  void main(){
    ink=paintSide.x/255.;
    gl_PointSize=1.;
    gl_Position=vec4(2.,2.,0.,1.);
    vec3 e1=b-a,e2=c-a,p=cross(rayDirection,e2);
    float det=dot(e1,p);
    if(abs(det)<0.000001 || det*paintSide.y<0.)return;
    vec3 s=position-a,q=cross(s,e1);
    float u=dot(s,p)/det,v=dot(rayDirection,q)/det,t=dot(e2,q)/det;
    if(u<0. || v<0. || u+v>1. || t<0.01 || t>${BOUNCE_REACH.toFixed(1)})return;
    gl_Position=vec4(rayPixel,2.*t/${BOUNCE_REACH.toFixed(1)}-1.,1.);
  }`;
const fragmentShader='varying float ink; void main(){gl_FragColor=vec4(ink,0.,0.,1.);}';

function staticCasters(T,map,stage){
  const plates=new Map(map.space.plates.map(p=>[p.id,p]));
  const objects=[],point=new T.Vector3();
  stage.updateWorldMatrix(true,true);
  function visit(object,support){
    const d=object.userData;
    if(!object.visible || d.translatedActivity || d.driftingCity || d.plateOccupant || d.terrainPreview)return;
    support=plates.get(d.plateId)??support;
    if(d.cabinetId || d.landmarkId){
      object.getWorldPosition(point);
      support=supportBelow(map,{x:point.x,y:-point.y-.1,z:point.z});
    }
    const mesh=object.environmentLod??object;
    const fixedCaster=d.nookTrackCell || (support && !support.drifting && !support.dynamic && !support.continuouslyDynamic);
    if(fixedCaster &&
        object.isMesh && !object.isSkinnedMesh && !object.isInstancedMesh && mesh.material?.visible && mesh.material.color){
      const g=mesh.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      objects.push({object,geometry:g,material:mesh.material,ground:d.staticGround||d.surveySurface?support?.id:null,
        bounds:g.boundingBox.clone().applyMatrix4(object.matrixWorld)});
    }
    for(const child of object.children)visit(child,support);
  }
  visit(stage,null);
  return objects;
}

function triangleBatch(T,casters,plate,origins){
  const a=[],b=[],c=[],paint=[],tint=new T.Color(),vertex=new T.Vector3(),color=new T.Color();
  for(const {object,geometry,material,ground,bounds} of casters){
    if(ground===plate.id || !origins.some(o=>o && bounds.distanceToPoint(o)<=BOUNCE_REACH))continue;
    const {position, color:colors}=geometry.attributes,idx=geometry.index;
    const start=geometry.drawRange.start,end=Math.min(idx?.count??position.count,start+geometry.drawRange.count);
    const front=material.side===T.DoubleSide?0:(material.side===T.BackSide?-1:1)*Math.sign(object.matrixWorld.determinant());
    for(let i=start;i+2<end;i+=3){
      const id=idx?idx.getX(i):i;
      tint.copy(material.color);
      if(material.vertexColors && colors)tint.multiply(color.fromBufferAttribute(colors,id));
      paint.push(nearestBounceInk(tint),front);
      for(const [k,array] of [[0,a],[1,b],[2,c]]){
        vertex.fromBufferAttribute(position,idx?idx.getX(i+k):i+k).applyMatrix4(object.matrixWorld);
        array.push(vertex.x,vertex.y,vertex.z);
      }
    }
  }
  const geometry=new T.InstancedBufferGeometry();
  for(const [name,array,size] of [['a',a,3],['b',b,3],['c',c,3],['paintSide',paint,2]]){
    geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(array),size));
  }
  geometry.instanceCount=paint.length/2;
  return geometry;
}

export function bakeDemoLighting(T,renderer,map,stage,ids){
  if(!renderer.capabilities.isWebGL2)throw Error('The demo light bake requires a WebGL 2 context.');
  const casters=staticCasters(T,map,stage),camera=new T.Camera(),scene=new T.Scene(),rows=[];
  const target=new T.WebGLRenderTarget(16,4,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,blending:T.NoBlending,toneMapped:false});
  const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
  const clear=renderer.getClearColor(new T.Color()).clone(),alpha=renderer.getClearAlpha();
  const pixels=new Uint8Array(16*4*4),direction=new T.Vector3();
  try{
    renderer.setRenderTarget(target);renderer.setClearColor(0,0);
    for(const id of ids){
      const p=map.space.plates.find(p=>p.id===id);
      if(!p || !completeLightNeighborhood(p,map.space))continue;
      const origins=Array.from({length:4},(_,q)=>{
        const x=p.minX+((q%2+.5)/2)*(p.maxX-p.minX),z=p.minZ+((Math.floor(q/2)+.5)/2)*(p.maxZ-p.minZ);
        return plateContains(p,x,z)?new T.Vector3(x,-plateFloorAt(p,x,z)+.1,z):null;
      });
      const geo=triangleBatch(T,casters,p,origins),points=new T.Points(geo,material);
      points.frustumCulled=false;scene.add(points);
      const votes=new Uint8Array(48),passes=[],starts=[],slots=[],columns=[];
      for(let q=0;q<4;q++)for(let col=0;col<16;col++){
        if(!origins[q])continue;
        starts.push(...origins[q].toArray());
        slots.push((col+.5)/8-1,(q+.5)/2-1);columns.push(col);
      }
      const directions=new T.Float32BufferAttribute(new Float32Array(starts.length),3);
      geo.setAttribute('position',new T.Float32BufferAttribute(starts,3));
      geo.setAttribute('rayDirection',directions);
      geo.setAttribute('rayPixel',new T.Float32BufferAttribute(slots,2));
      try{
        for(let pass=0;pass<2;pass++){
          for(let i=0;i<columns.length;i++)bounceDirection(direction,2*columns[i]+pass).toArray(directions.array,3*i);
          directions.needsUpdate=true;
          renderer.clear();renderer.render(scene,camera);
          renderer.readRenderTargetPixels(target,0,0,16,4,pixels);
          const result=[];
          for(let col=0;col<16;col++){
            let ink=0;
            for(let q=0;q<4;q++)ink|=pixels[(q*16+col)*4]<<(4*q);
            addLightVote(votes,ink);result.push(ink);
          }
          passes.push(result);
        }
        rows.push({id,revision:lightRevision(p),triangles:geo.instanceCount,passes,ink:lightInk(votes)});
      }finally{scene.remove(points);geo.dispose();}
    }
  }finally{
    renderer.setRenderTarget(previous,face,mip);renderer.setClearColor(clear,alpha);material.dispose();target.dispose();
  }
  return rows;
}
