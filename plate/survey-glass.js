import {walkingPaneTint,tesseractLook} from './arcade-palette.js';
import {deckGlints} from './course-slope.js';

// A historical survey point can lie outside a refitted board. Locate the
// measured cap by support identity. Keep its actual two triangles, including
// the diagonal and winding, even on a nonplanar ramp.
export function mountSurveyGlass(T,stage,own,course,{survey,terrain}){
  if(!tesseractLook || !course.lineup?.seats?.length || course.surveyRevision!==survey.revision)return;
  const {space,footprints}=terrain;
  if(course.space.plates!==space.plates)return;
  const supports=new Set(space.plates.map(plate=>plate.id));
  for(const sites of [survey.anchors,survey.sites]){
    for(const [id] of Object.values(sites))supports.add(id);
  }
  for(const seat of course.lineup.seats)supports.add(seat.support);
  const position=new Float32Array(supports.size*18),paint=new Float32Array(position.length);
  const corners=[[0,1,2],[0,2,3]];
  const color=new T.Color();
  let count=0;
  for(const id of supports){
    const part=footprints.get(id);
    if(!part)continue;
    // Faces 0 and 1 use the same top corners as recovered-terrain.
    for(let f=0;f<2;f++){
      const face=survey.faces[f], [a,b,c]=face.map(i=>part.points[i]);
      if((b[2]-a[2])*(c[0]-a[0])<=(b[0]-a[0])*(c[2]-a[2]))continue;
      const hex=Array.isArray(part.ink)?part.ink[f]:part.ink;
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
