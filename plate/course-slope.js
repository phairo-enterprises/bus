import {arcadeColors,arcadeFinish,stageStone,tesseractLook} from './arcade-palette.js';

// One profile per endpoint combination, shared by every length and color.
// Only the outer ends return around the corner. Adjacent cells meet at
// exactly the same section instead of adding a seam across the walkway.
export function finishCoursePlatform(T,tile,own,profiles,ends=3){
  if(!tesseractLook)return;
  let profile=profiles.get(ends);
  if(!profile){
    const points=[],colors=[],indices=[];
    function face(a,b,c,d,shade){
      const index=points.length/3;
      for(const point of [a,b,c,d]){
        points.push(...point);
        colors.push(shade,shade,shade);
      }
      indices.push(index,index+1,index+2,index,index+2,index+3);
    }
    function ring(y,cut){
      const left=-.5+(ends&1?cut:0),right=.5-(ends&2?cut:0),d=.5-cut;
      return [[left,y,-d],[left,y,d],[right,y,d],[right,y,-d]];
    }
    const rings=[ring(.5,0),ring(.28,0),ring(.12,.032),ring(-.31,.032),ring(-.5,0)];
    face(...rings[0],1);
    for(let k=0;k<4;k++){
      const a=rings[k],b=rings[k+1];
      for(let i=0;i<4;i++){
        if((i===0 && !(ends&1)) || (i===2 && !(ends&2)))continue;
        const j=(i+1)%4;
        face(a[i],b[i],b[j],a[j],[1.38,.5,.72,1.16][k]);
      }
    }
    // Software/cabinet blocks have closed undersides. The WebGL floor
    // retains its open base and original wire perimeter.
    if(tile.geometry.groups.length)face(...rings[4].reverse(),.5);
    const shape=own(new T.BufferGeometry());
    shape.setAttribute('position',new T.Float32BufferAttribute(points,3));
    shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    shape.setIndex(indices);shape.computeVertexNormals();
    const low=own(tile.geometry.clone());
    low.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(low.attributes.position.count*3).fill(1),3));
    profile={shape,low,paints:new Map()};
    profiles.set(ends,profile);
  }
  const color=tile.material.color.getHex();
  if(!profile.paints.has(color)){
    const paint=own(tile.material.clone());
    paint.vertexColors=true;
    profile.paints.set(color,paint);
  }
  tile.material=profile.paints.get(color);
  tile.geometry=profile.shape;
  tile.reliefLod={geometry:profile.low,error:.046};
}

// Course tuples use positive-down map y. The rendered top joins the same
// authored endpoint heights as the continuous collision surface.
export function addCourseSlope(T,stage,own,[x,leftY,width,rightY],surface){
  const section=new T.Shape();
  section.moveTo(0,0);section.lineTo(width,leftY-rightY);
  section.lineTo(width,leftY-rightY-12);section.lineTo(0,-12);section.closePath();
  const mesh=new T.Mesh(own(new T.ExtrudeGeometry(section,{depth:48,bevelEnabled:false})),surface);
  mesh.position.set(x,-leftY,-24);mesh.userData.staticGround=true;stage.add(mesh);
  return mesh;
}

// Build the colored strips into the road surface. Every point has one
// owner at the physical grade, even when viewed almost edge-on.
function roadDeck(T,id,w,d,base,rect){
  const stripe=base.clone().lerp(new T.Color(tesseractLook?arcadeFinish(arcadeColors.yellow).shine:0xf0e1b4),.8);
  const crossing=id.endsWith('-crossing');
  const station=id==='cartown-station-platform';
  const mark=crossing || station || id.endsWith('-street') || id.endsWith('-grade');
  if(!mark){rect(0,0,w,d,base);return;}
  const length=crossing?d:w,breadth=crossing?w:d;
  const strip=(a,b,c,e,color=base)=>{
    if(b<=a || e<=c)return;
    if(crossing)rect(c,a,e,b,color);
    else rect(a,c,b,e,color);
  };
  const l=crossing||station?5:d/2,r=crossing?w-5:l+2;
  strip(0,length,0,l);strip(0,length,r,breadth);
  let end=0;
  const size=crossing?5:station?w:15;
  for(let at=station?0:crossing?5:8;at+size<=length;at+=crossing?12:33){
    strip(end,at,l,r);strip(at,at+size,l,r,stripe);
    end=at+size;
  }
  strip(end,length,l,r);
}

// Both renderers use one indexed draw per terrace. Folded leaves and flower
// heads grow from the grade, and all side relief cuts into the existing slab.
export function addDepthCourse(T,stage,own,course){
  if(!course)return;
  const {style}=course;
  const surface=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.94}));
  for(const p of course.plates){
    const w=p.maxX-p.minX,d=p.maxZ-p.minZ,thickness=14;
    const base=new T.Color(stageStone(p.color,style));
    const tint=(ink,t)=>base.clone().lerp(new T.Color(ink),t);
    const tone=t=>base.clone().multiplyScalar(t);
    const corner=(x,z,below=0)=>[x,-p.gradeX*x/w-below,z];
    const rim=[corner(0,0),corner(0,d),corner(w,d),corner(w,0)];
    const foot=rim.map(([x,y,z])=>[x,y-thickness,z]);
    const hollow=style==='hollow',street=style==='streets';
    const plants=style==='canopy'||style==='meadow'||(style==='garden' && p.id.endsWith('-bed'));
    const inset=Math.min(hollow?3:street?1:2,w*.1,d*.1);
    function build(detailed){
      const points=[],colors=[],indices=[];
      function face(vertices,color){
        const start=points.length/3;
        for(const v of vertices){points.push(...v);colors.push(color.r,color.g,color.b);}
        for(let i=2;i<vertices.length;i++)indices.push(start,start+i-1,start+i);
      }
      const rect=(x,z,x1,z1,paint)=>face([corner(x,z),corner(x,z1),corner(x1,z1),corner(x1,z)],paint);
      if(street)roadDeck(T,p.id,w,d,base,rect);
      else face(rim,base);
      face([...foot].reverse(),tone(.48));
      // Facet the underside of the overhang. Doomland's red seam runs
      // through a real recess between two irregular overhanging strata.
      const ring=(depth,cut)=>rim.map(([x,y,z],i)=>[x+(x?-cut:cut),
        y-depth-(hollow?[0,1,3,1][i]:0),z+(z?-cut:cut)]);
      const layers=detailed?[rim,ring(hollow?3:2,0),ring(4,inset),ring(hollow?6:10,inset),foot]:[rim,foot];
      const paints=detailed?[tone(.9),tone(.51),hollow?tint(arcadeFinish(arcadeColors.red).accent,.57):tone(.62),tone(.73)]:[tone(.7)];
      for(let k=0;k<paints.length;k++){
        const high=layers[k],low=layers[k+1];
        for(let i=0;i<4;i++){
          const j=(i+1)%4;
          face([high[i],low[i],low[j],high[j]],paints[k]);
        }
      }
      if(detailed && plants){
        const green=tint(tesseractLook?arcadeFinish(arcadeColors.green).accent:0x9cbc7c,.46);
        const gold=tint(arcadeFinish(arcadeColors.yellow).accent,.4);
        const shadow=tone(.56);
        // A pointed leaf has a raised midrib and two distinct lit flanks.
        function leaf(x,z,dx,dz,height,color,root=0){
          const a=corner(x,z,-root),b=corner(x+dx,z+dz,-height);
          const fold=root+.28*(height-root);
          const left=corner(x+.45*dx-.29*dz,z+.45*dz+.29*dx,-fold);
          const right=corner(x+.45*dx+.29*dz,z+.45*dz-.29*dx,-fold);
          face([a,left,b],color);face([a,b,right],color.clone().multiplyScalar(.78));
          face([a,right,left],shadow);face([left,right,b],shadow);
        }
        if(style==='garden'){
          for(let x=6;x+7<w;x+=15){
            // Taper the soil at both ends of the furrow.
            const a=corner(x,6),b=corner(x,d-6),c=corner(x+7,d-6),e=corner(x+7,6);
            const l=corner(x+3.5,9,-1.4),r=corner(x+3.5,d-9,-1.4);
            face([a,b,r,l],tone(.65));face([l,r,c,e],tone(.51));
            face([a,l,e],shadow);face([b,c,r],shadow);
            for(let z=11;z+7<d;z+=15){
              leaf(x+3.5,z,-3,3.2,4.6,green,1.35);
              leaf(x+3.5,z,3,-2.5,3.6,gold,1.35);
            }
          }
        }else if(style==='meadow'){
          const petal=tint(tesseractLook?arcadeFinish(arcadeColors.purple).accent:0xf0d399,.66);
          for(let x=13;x+6<w;x+=28){
            const z=6+(x*7)%Math.max(1,d-16);
            leaf(x,z,-4,3,2.8,green);leaf(x,z,5,1,2.4,green);
            const bud=corner(x,z,-4.3),root=corner(x,z);
            const cup=[[0,-2],[-2,0],[0,2],[2,0]].map(([dx,dz])=>corner(x+dx,z+dz,-3.6));
            for(let i=0;i<4;i++){
              const j=(i+1)%4;
              face([root,cup[j],cup[i]],petal);
              face([bud,cup[i],cup[j]],gold);
            }
          }
        }else{
          for(let x=14;x+11<w;x+=35){
            leaf(x,9,9,-3,3.5,gold);leaf(x,9,-5,-4,4.6,green);
            leaf(x,9,1,7,2.8,green);
          }
        }
      }
      const g=own(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(points,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
      return g;
    }
    const mesh=new T.Mesh(build(true),surface);
    mesh.reliefLod={geometry:build(false),error:plants?5:Math.SQRT2*inset};
    mesh.position.set(p.minX,-p.floor,p.minZ);
    mesh.userData.staticGround=true;mesh.userData.plateId=p.id;stage.add(mesh);
  }
}
