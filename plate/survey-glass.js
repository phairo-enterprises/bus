import {walkingPaneTint,tesseractLook} from './arcade-palette.js';
import {deckGlints} from './course-slope.js';

function walkingSupports(survey,{space,walkSupports=[]},seats){
  const supports=new Set(space.plates.map(plate=>plate.id));
  for(const id of walkSupports)supports.add(id);
  for(const sites of [survey.anchors,survey.sites]){
    for(const [id] of Object.values(sites))supports.add(id);
  }
  for(const seat of seats)supports.add(seat.support);
  return supports;
}
function upward(part,face){
  const [a,b,c]=face.map(i=>part.points[i]);
  return (b[2]-a[2])*(c[0]-a[0])>(b[0]-a[0])*(c[2]-a[2]);
}

// Registered groups append one non-indexed mesh in survey order. Verify
// each cap against the actual six corners before recording a source offset.
export function indexSurveyCaps(stage,first,course,{survey,terrain}){
  if(!terrain?.groups || course.surveyRevision!==survey.revision || course.space.plates!==terrain.space.plates)return;
  const seats=course.lineup?.seats??survey.lineup?.seats??[];
  const supports=walkingSupports(survey,terrain,seats);
  const starts=new Set(seats.map(seat=>seat.support));
  const stride=survey.faces.length*3;
  for(const parts of terrain.groups.values()){
    const mesh=stage.children[first++],g=mesh?.geometry,p=g?.attributes.position;
    if(!mesh?.userData?.surveySurface || g?.index || p?.count!==parts.length*stride)continue;
    // The renderer can split the original paint batch at verified solid
    // boundaries without touching the measured terrain or collision data.
    g.surveyStride=stride;
    const pairs=[],lineup=[];
    for(let i=0;i<parts.length;i++){
      const part=parts[i],firstFace=part.walkFace??0,base=i*stride+3*firstFace;
      if(!supports.has(part.id))continue;
      let valid=true;
      for(let f=0;f<2 && valid;f++){
        const face=survey.faces[firstFace+f];
        if(!upward(part,face)){valid=false;break;}
        for(let k=0;k<3;k++){
          const [x,y,z]=part.points[face[k]],j=base+3*f+k;
          if(p.getX(j)!==x || p.getY(j)!==-y || p.getZ(j)!==z){valid=false;break;}
        }
      }
      if(!valid)continue;
      pairs.push(base);
      if(starts.has(part.id))lineup.push(base);
    }
    if(pairs.length)g.surveyCaps={positions:p,version:p.version,pairs,lineup};
  }
}

// A historical survey point can lie outside a refitted board. Locate the
// measured cap by support identity. Keep its actual two triangles, including
// the diagonal and winding, even on a nonplanar ramp.
export function mountSurveyGlass(T,stage,own,course,{survey,terrain}){
  if(!tesseractLook || !course.lineup?.seats?.length || course.surveyRevision!==survey.revision)return;
  const {space,footprints}=terrain;
  if(course.space.plates!==space.plates)return;
  const supports=walkingSupports(survey,terrain,course.lineup.seats);
  const position=new Float32Array(supports.size*18),paint=new Float32Array(position.length);
  const corners=[[0,1,2],[0,2,3]];
  const color=new T.Color();
  let count=0;
  for(const id of supports){
    const part=footprints.get(id);
    if(!part)continue;
    // A board mounted on edge exposes its long side as the walking face.
    for(let f=0;f<2;f++){
      const index=(part.walkFace??0)+f,face=survey.faces[index];
      if(!upward(part,face))continue;
      const hex=Array.isArray(part.ink)?part.ink[index]:part.ink;
      color.setHex(walkingPaneTint(hex));
      for(let i=0;i<3;i++){
        const [x,y,z]=part.points[face[i]];
        const light=deckGlints[corners[f][i]];
        position[count]=x;position[count+1]=-y;position[count+2]=z;
        paint[count]=color.r*light;paint[count+1]=color.g*light;paint[count+2]=color.b*light;
        count+=3;
      }
    }
  }
  if(!count)return;
  const geometry=own(new T.BufferGeometry());
  geometry.setAttribute('position',new T.BufferAttribute(position.subarray(0,count),3));
  geometry.setAttribute('color',new T.BufferAttribute(paint.subarray(0,count),3));
  geometry.computeBoundingSphere();
  const material=own(new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.44,depthWrite:false}));
  const pane=new T.Mesh(geometry,material);
  pane.name='Survey walk glass';
  Object.assign(pane.userData,{staticGround:true,surveySurface:true,walkGlass:true,surveyWalkGlass:true});
  stage.add(pane);
  return pane;
}
