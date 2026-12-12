import {arcadeFinish,courtyardFinish,mixSwatches,originalCourtyard} from './arcade-palette.js';
import {plateFloorAt} from './tectonic-plates.js';
import {crownPanels} from './nook-crowns.js';

// The side and height of each aperture, in half-widths and headroom respectively.
// Posts stay outside the lane. Each roof can be recognized in silhouette.
const arches={
  prism:[[-1.07,0],[-1.07,.73],[-.73,1],[.73,1],[1.07,.73],[1.07,0]],
  foundry:[[-1.08,0],[-1.08,.88],[-.9,.88],[-.9,1],[.9,1],[.9,.88],[1.08,.88],[1.08,0]],
  signal:[[-1.09,0],[-1.09,.74],[-.56,1.12],[.55,1.12],[1.09,.85],[1.09,0]],
  garden:[[-1.08,0],[-1.12,.61],[-.76,.94],[0,1.19],[.76,.94],[1.12,.61],[1.08,0]],
  switchback:[[-1.07,0],[-1.07,1.07],[.13,1.07],[.46,.88],[1.07,.88],[1.07,0]],
  ribbon:[[-1.07,0],[-1.13,.63],[-.8,.94],[.2,1.13],[.87,1],[1.12,.66],[1.07,0]]
};
const cellSize=1536;
const panelLength=1024;
const lerp=(a,b,t)=>a+(b-a)*t;
const preparedTracks=new WeakMap();

function buildCells(T,tracks){
  const cells=new Map(),color=new T.Color();
  function cellFor(a,b,c,d){
    const cx=Math.floor((a[0]+b[0]+c[0]+d[0])/(4*cellSize));
    const cy=Math.floor((a[1]+b[1]+c[1]+d[1])/(4*cellSize));
    const cz=Math.floor((a[2]+b[2]+c[2]+d[2])/(4*cellSize));
    const key=cx+','+cy+','+cz;
    let cell=cells.get(key);
    if(!cell){
      cell={origin:[cx,cy,cz].map(v=>(v+.5)*cellSize),vertices:[],colors:[],indices:[],soffits:[],error:0};
      cells.set(key,cell);
    }
    return cell;
  }
  function quad(a,b,c,d,ink,soffit){
    const cell=soffit??cellFor(a,b,c,d);
    const start=cell.vertices.length/3;
    color.setHex(ink);
    for(const [x,y,z] of [a,b,c,d]){
      cell.vertices.push(x-cell.origin[0],y-cell.origin[1],z-cell.origin[2]);
      cell.colors.push(color.r,color.g,color.b);
    }
    const indices=soffit?cell.soffits:cell.indices;
    indices.push(start,start+1,start+2,start,start+2,start+3);
    return cell;
  }

  for(const plate of tracks){
    const {width,ink,style,detail,entry,from,to}=plate.nookTrack;
    const length=Math.hypot(to[0]-from[0],to[2]-from[2]);
    const [leftIn,leftOut,rightOut,rightIn]=plate.corners;
    // The host records use the serialized enamel. Draw factory ramps in
    // their lamp hue without bleaching the cap or recoloring custom paint.
    const source=arcadeFinish(ink),base=plate.color??source.enamel;
    const factory=originalCourtyard && base===source.enamel;
    const finish=factory?courtyardFinish(ink):source;
    crownPanels(plate.nookTrack,finish,quad);
    const deck=factory?finish.enamel:mixSwatches(base,finish.shine,.22);
    // A shared cobalt structural frame separates crossing runs. The
    // upper deck, rim and change-of-direction signals keep the route hue.
    const sidePaint=factory?mixSwatches(0x224fff,finish.dark,.38):mixSwatches(finish.enamel,ink,.12);
    const shoulder=mixSwatches(finish.accent,finish.enamel,.26);
    const height=Math.max(60,Math.min(2*width,110)),lip=Math.max(1.4,Math.min(6,width*.055));
    // The miter at a welded bend can skew either end in X and Z. Interpolate
    // its true cross-sections and sample the collision plane at each vertex.
    function at(t,across,up=0){
      const ratio=(across+1)*.5;
      const x=lerp(lerp(leftIn[0],leftOut[0],t),lerp(rightIn[0],rightOut[0],t),ratio);
      const z=lerp(lerp(leftIn[1],leftOut[1],t),lerp(rightIn[1],rightOut[1],t),ratio);
      return [x,-plateFloorAt(plate,x,z)+up,z];
    }
    const depth=plate.thickness;
    const segments=Math.max(1,Math.ceil(length/panelLength));
    function diagonal(t,up){
      const x=lerp(leftIn[0],rightOut[0],t),z=lerp(leftIn[1],rightOut[1],t);
      return [x,-plateFloorAt(plate,x,z)+up,z];
    }
    function skin(start,end,up,ink){
      if(segments===1){
        quad(at(start,-1,up),at(end,-1,up),at(end,1,up),at(start,1,up),ink);
      }else{
        // On a banked turn the two triangular collision planes can differ.
        // Split along their shared original diagonal even at a cell boundary.
        const a=diagonal(start,up),b=diagonal(end,up);
        quad(at(start,-1,up),at(end,-1,up),b,a,ink);
        quad(a,b,at(end,1,up),at(start,1,up),ink);
      }
    }
    for(let i=0;i<segments;i++){
      const start=i/segments,end=(i+1)/segments;
      skin(start,end,0,deck);skin(start,end,-depth,factory?0x154fd0:finish.shadow);
      for(const side of [-1,1]){
        // Carry the outer fascia up to the actual lip. The former gap
        // exposed sky between the banked shoulder and the outside wall.
        quad(at(start,side,lip),at(start,side,-depth),at(end,side,-depth),at(end,side,lip),sidePaint);
        quad(at(start,.89*side),at(end,.89*side),at(end,side,lip),at(start,side,lip),shoulder);
      }
    }
    if(entry || detail==='approach'){
      quad(at(0,1),at(0,-1),at(0,-1,-depth),at(0,1,-depth),finish.edge);
    }
    if(!plate.nookTrack.next?.length){
      quad(at(1,-1),at(1,1),at(1,1,-depth),at(1,-1,-depth),finish.edge);
    }

    const profile=arches[style]??arches.prism;
    const rimDepth=Math.min(.10,Math.max(2,width*.085)/Math.max(1,length));
    function arch(t,scale,paint){
      for(let i=1;i<profile.length;i++){
        const [ax,ay]=profile[i-1],[bx,by]=profile[i];
        const frontA=at(t-rimDepth,ax*scale,ay*height*scale);
        const frontB=at(t-rimDepth,bx*scale,by*height*scale);
        const backA=at(t+rimDepth,ax*scale,ay*height*scale);
        const backB=at(t+rimDepth,bx*scale,by*height*scale);
        const spineA=at(t,ax*(scale+.08),ay*height*(scale+.08));
        const spineB=at(t,bx*(scale+.08),by*height*(scale+.08));
        const cell=quad(frontA,frontB,spineB,spineA,paint);
        quad(spineA,spineB,backB,backA,finish.enamel);
        // The soffit closes the triangular rib above the runner. Existing
        // tunnel roof panels already cover the inboard edge between ribs.
        if(entry || detail==='mouth' || Math.min(ay,by)<.8){
          // Keep the return in the same cell. Only drop it when the gap
          // between both retained edges projects to less than one pixel.
          const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
          cell.error=Math.max(cell.error,gap(frontA,backA),gap(frontB,backB));
          quad(frontA,backA,backB,frontB,finish.dark,cell);
        }
      }
    }
    if(detail==='mouth' || entry){
      // Two apertures and their sloping corner struts echo the wire hypercube.
      arch(.18,1.20,finish.accent);arch(.72,1,finish.edge);
      for(const side of [-1,1]){
        quad(at(.18,side*1.28,height*.71),at(.18,side*1.28,height*.77),
          at(.72,side*1.075,height*.64),at(.72,side*1.075,height*.58),finish.edge);
      }
    }else if(detail==='tunnel'){
      arch(.17,1,finish.edge);arch(.81,1,shoulder);
      // Cover the roof between the ribs and leave both flanks open.
      for(let i=1;i<profile.length;i++){
        const [ax,ay]=profile[i-1],[bx,by]=profile[i];
        if(Math.min(ay,by)<.8)continue;
        quad(at(.17,ax,ay*height),at(.17,bx,by*height),at(.81,bx,by*height),at(.81,ax,ay*height),
          i%2?finish.dark:sidePaint);
      }
    }else if(detail==='bridge'){
      // The girders hang below the running surface and open toward the basin.
      const drop=Math.min(width*.38,30);
      for(const side of [-1,1]){
        quad(at(.05,side,-depth),at(.48,side,-depth-drop),at(.52,side,-depth-drop),at(.13,side,-depth),finish.edge);
        quad(at(.48,side,-depth-drop),at(.88,side,-depth),at(.96,side,-depth),at(.52,side,-depth-drop),sidePaint);
      }
    }

    // Route signs belong to the graph. A portal can also be a switch,
    // and a receiving apron can begin at a merge.
    if(plate.nookTrack.next?.length>1){
      for(const side of [-1,1]){
        const mark=(t,x)=>at(t,side*x,1.2);
        const ink=side===plate.nookTrack.branchSide?finish.lamp:finish.shine;
        quad(mark(.19,.085),mark(.20,.22),mark(.58,.49),mark(.60,.35),ink);
        quad(mark(.56,.24),mark(.51,.63),mark(.72,.54),mark(.78,.52),ink);
      }
    }
    if(plate.nookTrack.rejoin){
      for(const side of [-1,1]){
        quad(at(.07,side*.78,1),at(.07,side*.58,1),
          at(.36,side*.13,1),at(.36,side*.30,1),finish.shine);
      }
    }
    if(detail==='runout'){
      // The progressively closer edge bands follow the widening braking bed.
      // Leave the middle open for a view of the actual landing surface.
      for(const t of [.19,.49,.69,.82]){
        for(const side of [-1,1]){
          quad(at(t,side*.48,.9),at(t,side*.85,.9),
            at(t+.045,side*.85,.9),at(t+.045,side*.48,.9),finish.shine);
        }
      }
    }
  }
  const specs=[];
  for(const [key,cell] of cells){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(cell.vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(cell.colors,3));
    const coarseCount=cell.indices.length;
    g.setIndex(cell.indices.concat(cell.soffits));g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    specs.push({source:g,origin:cell.origin,key,coarseCount,error:cell.error});
  }
  return specs;
}

export function addNookTrackDetails(T,stage,own,plates){
  const tracks=plates.filter(p=>p.region==='nook-track');
  if(!tracks.length)return;
  let cached=preparedTracks.get(tracks[0]);
  if(!cached || cached.tracks.length!==tracks.length || !tracks.every((p,i)=>p===cached.tracks[i])){
    cached={tracks,specs:buildCells(T,tracks)};
    preparedTracks.set(tracks[0],cached);
  }
  const paint=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.76,metalness:.08,side:T.DoubleSide}));
  for(const {source,origin,key,coarseCount,error} of cached.specs){
    // Stream rebuilds carry the same immutable course records into a new
    // stage. Reuse their CPU bytes while keeping GPU ownership per stage.
    const g=own(new T.BufferGeometry());
    for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,new T.BufferAttribute(attr.array,attr.itemSize));
    g.setIndex(new T.BufferAttribute(source.index.array,1));
    g.boundingBox=source.boundingBox.clone();g.boundingSphere=source.boundingSphere.clone();
    const mesh=new T.Mesh(g,paint);
    if(error){
      // Both buffers belong to this stage. Share the vertex upload and
      // use a shorter immutable view of the same CPU index array.
      const coarse=own(new T.BufferGeometry());
      for(const [name,attr] of Object.entries(g.attributes))coarse.setAttribute(name,attr);
      coarse.setIndex(new T.BufferAttribute(source.index.array.subarray(0,coarseCount),1));
      coarse.boundingBox=g.boundingBox.clone();coarse.boundingSphere=g.boundingSphere.clone();
      mesh.reliefLod={geometry:coarse,error};
    }
    mesh.name='Nook track '+key;
    mesh.userData.nookTrackCell=true;
    mesh.position.set(...origin);
    stage.add(mesh);
  }
}
