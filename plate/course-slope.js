import {arcadeColors,arcadeFinish,originalCourtyard,stageStone,stageFinish,tesseractLook} from './arcade-palette.js';
import {distanceGlass} from './plate-materials.js';

// The pane follows the same near-to-far finish as the cabinet windows. At a
// distance the low-detail box can share the plane, so bias just the cover.
function courseGlass(T,own,ink){
  const solid=own(new T.MeshBasicMaterial({color:ink,vertexColors:true,polygonOffset:true,polygonOffsetUnits:-1}));
  return distanceGlass(solid,.44,own);
}
function glazeDeck(T,body,geometry,levels){
  const pane=new T.Mesh(geometry,levels[0]);
  pane.glassLod=levels;
  body?.add(pane);
  return pane;
}
export const deckGlints=Object.freeze([.49,1.2,1.65,.85]);
function deckPane(T,own,corners){
  const glass=own(new T.BufferGeometry());
  glass.setAttribute('position',new T.Float32BufferAttribute(corners.flat(),3));
  // Modulate the existing enamel edge tint across the pane.
  glass.setAttribute('color',new T.Float32BufferAttribute(deckGlints.flatMap(k=>[k,k,k]),3));
  glass.setIndex([0,1,2,0,2,3]);glass.computeVertexNormals();
  return glass;
}

// One profile per endpoint combination, shared by every length and color.
// Only the outer ends return around the corner. Adjacent cells meet at
// exactly the same section instead of adding a seam across the walkway.
export function finishCoursePlatform(T,tile,own,profiles,ends=3,ink=stageFinish().edge,span=1){
  if(!tesseractLook)return;
  let profile=profiles.get(ends);
  if(!profile){
    const points=[],colors=[],indices=[];
    function face(a,b,c,d,shade){
      const index=points.length/3;
      for(const point of d?[a,b,c,d]:[a,b,c]){
        points.push(...point);
        colors.push(shade,shade,shade);
      }
      indices.push(index,index+1,index+2);
      if(d)indices.push(index,index+2,index+3);
    }
    function ring(y,cut){
      const left=-.5+(ends&1?cut:0),right=.5-(ends&2?cut:0),d=.5-cut;
      return [[left,y,-d],[left,y,d],[right,y,d],[right,y,-d]];
    }
    const rings=[ring(.5,0),ring(.28,0),ring(.12,.032),ring(-.31,.032),ring(-.5,0)];
    // The top of the glass remains on the landing. Cut the solid below
    // the glass to leave a shaded channel between two sloped shoulders.
    const lip=ring(.5,.05),bed=ring(.28,.10);
    for(let i=0;i<4;i++){
      if((i===0 && !(ends&1)) || (i===2 && !(ends&2)))continue;
      const j=(i+1)%4;
      face(rings[0][i],rings[0][j],lip[j],lip[i],1.24);
      face(lip[i],lip[j],bed[j],bed[i],i===1?.66:1.4);
    }
    const cross=(v,z)=>[v[0],.42,z];
    const left=cross(bed[0],-.08),right=cross(bed[3],-.08);
    face(bed[0],left,right,bed[3],.28);
    face(left,bed[1],bed[2],right,.8);
    // Close the small fold on the two outside ends of the landing.
    if(ends&1)face(bed[0],bed[1],left,null,.52);
    if(ends&2)face(bed[2],bed[3],right,null,.52);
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
    profile={shape,low,lip,panes:new Map(),paints:new Map()};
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
  // The distant proxy also fills the recessed channel. Account for the
  // full vertical gap in the screen-space error bound.
  const {x,y,z}=tile.scale;
  tile.reliefLod={geometry:profile.low,error:Math.max(.046,.22*y/Math.max(x,y,z))};
  if(!span)return;
  if(!profile.panes.has(ink))profile.panes.set(ink,courseGlass(T,own,ink));
  const levels=profile.panes.get(ink);
  if(span===1){
    profile.glass??=deckPane(T,own,profile.lip);
    return glazeDeck(T,tile,profile.glass,levels);
  }
  // Split the opaque cells for the normal sight tests. The continuous window
  // has no internal cuts. Give the window its own bounds, material and layer.
  const shape=profile.cover??=deckPane(T,own,[[-.5,.5,-.45],[-.5,.5,.45],[.5,.5,.45],[.5,.5,-.45]]);
  const pane=glazeDeck(T,null,shape,levels);
  pane.position.copy(tile.position);
  pane.position.x+=tile.scale.x*(span-1)*.5;
  pane.scale.copy(tile.scale);pane.scale.x*=span-.1;
  return pane;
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

// Mark Bridge has two continuous gangways and a broken center lane. Form
// the arches inside the gangways, never across the gaps in the center lane.
function bridgeSection(p,deckFloor,detailed,{w,d,corner,face,base}){
  const crown=p.id==='bridge-crown-north'||p.id==='bridge-crown-south';
  const shore=p.id.endsWith('-abutment');
  const pier=crown||shore||p.id.endsWith('-pier');
  // Keep the chosen single-color family or vanilla stone outside Rainbow.
  const paint=(ink,value)=>originalCourtyard?base.clone().setHex(ink):base.clone().multiplyScalar(value);
  const top=paint(crown?0xffb521:pier?0x1499bd:0xff7538,1);
  const rim=paint(crown?0xffff80:pier?arcadeColors.cyan:0xffcc50,1.2);
  const body=paint(0x214eaa,.68);
  const edge=paint(crown?0xff9b38:0x1582c1,.84);
  const shade=body.clone().multiplyScalar(.73);
  const underside=body.clone().multiplyScalar(.48);
  const ring=(below,x,z)=>[corner(x,z,below),corner(x,d-z,below),
    corner(w-x,d-z,below),corner(w-x,z,below)];
  let row=ring(0,0,0);
  face(row,top);
  function band(below,x,z,color){
    const next=ring(below,x,z);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face([row[i],next[i],next[j],row[j]],color);
    }
    row=next;
  }
  if(detailed){
    band(3,0,0,rim);
    band(5,1.5,1.5,underside);
    band(11,1.5,1.5,body);
  }
  if(pier){
    band(14,0,0,body);
    // Cut back the corners below the rectangular cap. Keep the bearing
    // faces full width until the ends of the arch have joined the pier.
    function pierBand(below,x,z,cut,front,bevel,side=front){
      const next=[corner(x,z+cut,below),corner(x,d-z-cut,below),
        corner(x+cut,d-z,below),corner(w-x-cut,d-z,below),
        corner(w-x,d-z-cut,below),corner(w-x,z+cut,below),
        corner(w-x-cut,z,below),corner(x+cut,z,below)];
      for(let i=0;i<4;i++){
        const j=(i+1)%4,a=2*i,b=2*j;
        const start=row.length===4?row[i]:row[a],end=row.length===4?row[j]:row[a+1];
        face([start,next[a],next[a+1],end],i%2===0?side:front);
        if(row.length===4)face([end,next[a+1],next[b]],bevel);
        else face([end,next[a+1],next[b],row[b]],bevel);
      }
      row=next;
    }
    // The raised pair reach the same footing elevation as the approaches.
    const lift=deckFloor-p.floor;
    const neck=shore?5:crown?10:14;
    pierBand(26,0,5,12,underside,shade);
    pierBand(58,0,5,12,body,edge,shade);
    pierBand(78,neck,22,8,underside,shade);
    pierBand(98+lift,neck,22,8,body,edge,shade);
    if(detailed)pierBand(101+lift,neck-2,20,8,rim,rim);
    pierBand(110+lift,neck-4,18,8,body,edge,shade);
    pierBand(122+lift,neck+3,26,6,underside,shade);
    face(row.reverse(),underside);
    return;
  }
  // The two open spandrels leave daylight between the arch and deck.
  // Shear the entire profile by the authored grade on the crown ramps.
  const rib=(x,upper,lower)=>[corner(x,4,upper),corner(x,d-4,upper),
    corner(x,d-4,lower),corner(x,4,lower)];
  const sections=[rib(0,46,58),rib(.16*w,24,34),rib(.4*w,14,23),
    rib(.6*w,14,23),rib(.84*w,24,34),rib(w,46,58)];
  // Share both edges at the arch apex with the underside of the deck.
  const low=ring(14,0,4),left=sections[2],right=sections[3];
  function lip(start,lo,joinA,joinB,hi,end){
    face([start,lo,joinA],body);
    face([start,joinA,joinB,end],body);
    face([end,joinB,hi],body);
  }
  lip(row[1],low[1],left[1],right[1],low[2],row[2]);
  lip(row[3],low[3],right[0],left[0],low[0],row[0]);
  face([row[0],low[0],low[1],row[1]],body);
  face([row[2],low[2],low[3],row[3]],body);
  face([low[0],left[0],left[1],low[1]],underside);
  face([right[0],low[3],low[2],right[1]],underside);
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],b=sections[i];
    const apex=a===left;
    if(!apex)face([a[0],a[1],b[1],b[0]],body);
    const color=apex?rim:top;
    face([a[1],a[2],b[2],b[1]],color);
    face([a[2],a[3],b[3],b[2]],underside);
    face([a[3],a[0],b[0],b[3]],color);
  }
  face(sections[0].reverse(),body);
  face(sections.at(-1),body);
}

// Both renderers share the indexed terrace body. Only the canopy path
// carries an additional two-triangle pane, using the existing stage tones.
export function addDepthCourse(T,stage,own,course){
  if(!course)return;
  const {style}=course;
  const canopy=tesseractLook && style==='canopy'?courseGlass(T,own,stageFinish(style).edge):null;
  const bridgeFloor=style==='crossing'?course.plates.find(p=>p.id==='bridge-west-abutment')?.floor:undefined;
  const surface=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.94}));
  for(const p of course.plates){
    const w=p.maxX-p.minX,d=p.maxZ-p.minZ,thickness=14;
    const base=new T.Color(stageStone(p.color,style));
    const tint=(ink,t)=>base.clone().lerp(new T.Color(ink),t);
    const tone=t=>base.clone().multiplyScalar(t);
    const corner=(x,z,below=0)=>[x,-p.gradeX*x/w-below,z];
    const rim=[corner(0,0),corner(0,d),corner(w,d),corner(w,0)];
    const island=style==='islands' && p.id.startsWith('momentum-') && momentumProfile(p);
    if(island && tesseractLook)base.setHex(stageStone(island.top,style));
    const trim=Math.min(3,w*.08,d*.08);
    const well=canopy && [corner(trim,trim),corner(trim,d-trim),corner(w-trim,d-trim),corner(w-trim,trim)];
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
      function geometry(){
        const g=own(new T.BufferGeometry());
        g.setAttribute('position',new T.Float32BufferAttribute(points,3));
        g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
        return g;
      }
      if(bridgeFloor!==undefined){
        bridgeSection(p,bridgeFloor,detailed,{w,d,corner,face,base});
        return geometry();
      }
      const rect=(x,z,x1,z1,paint)=>face([corner(x,z),corner(x,z1),corner(x1,z1),corner(x1,z)],paint);
      if(street)roadDeck(T,p.id,w,d,base,rect);
      else if(well && detailed){
        // Keep the foil and frame on the exact grade under the window.
        // The two long, differently lit sides follow the authored incline.
        for(let i=0;i<4;i++){
          const j=(i+1)%4;
          face([rim[i],rim[j],well[j],well[i]],tone([.75,.49,.83,1][i]));
        }
        face(well,tone(.46));
      }
      else face(rim,base);
      if(island){
        momentumRelief(island,detailed,{w,d,rim,corner,face,tone,tint});
      }else{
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
      return geometry();
    }
    const mesh=new T.Mesh(build(true),surface);
    mesh.reliefLod={geometry:build(false),error:plants?5:Math.SQRT2*inset};
    if(well)glazeDeck(T,mesh,deckPane(T,own,well),canopy);
    mesh.position.set(p.minX,-p.floor,p.minZ);
    mesh.userData.staticGround=true;mesh.userData.plateId=p.id;stage.add(mesh);
  }
}

// Lacks Momentum: a single warm skipping stone between the two open drops.
// Carry the lower shelf's blue up both ramps, stopping at the common landings.
function momentumProfile({id,gradeX}){
  switch(id){
    case 'momentum-skipping-stone':return {top:0xffb82c,depth:52,split:true};
    case 'momentum-west-lip':return {top:0x42eccb,depth:39,tip:.68};
    case 'momentum-east-island':return {top:0x42eccb,depth:48,tip:.34};
    case 'momentum-upper-grade':case 'momentum-east-grade':case 'momentum-east-neck':
      return {top:0x22ccbc,ramp:true};
    case 'momentum-catch-shelf':return {top:0x287bd4,depth:74,tip:.58};
    case 'momentum-low-descent':case 'momentum-low-rise':return {top:0x3698ec,ramp:true};
    default:return gradeX?{top:0x389ea8,ramp:true}:{top:0x55cdb9,depth:42};
  }
}

// The sides fold inward below the unchanged cap. Keep the full silhouette
// at distance, omitting only the narrow recess under the bright rim.
function momentumRelief({depth,tip=.5,ramp,split},detailed,{w,d,rim,corner,face,tone,tint}){
  const lip=tint(arcadeColors.wire,.46);
  const stone=tesseractLook?tint(stageStone(split?0xe22655:0x1c398e,'islands'),.68):tone(.64);
  const shade=k=>stone.clone().multiplyScalar(k);
  let ring=rim;
  function band(drop,inset,paint){
    const next=rim.map(([x,,z])=>corner(x?x-inset:inset,z?z-inset:inset,drop));
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face([ring[i],next[i],next[j],ring[j]],paint);
    }
    ring=next;
  }
  if(detailed){
    band(3,0,lip);
    band(5,2,shade(.53));
    band(7,2,tone(.72));
  }
  band(9,0,detailed?tone(.95):lip);
  if(ramp){
    band(17,6,stone);
    face(ring.reverse(),shade(.56));
    return;
  }
  const shoulder=[[.06,.24,.35],[.09,.79,.22],[.23,.94,.49],[split ? .58 : .73,.96,.27],
    [.95,.73,.4],[.91,.18,.32],[.69,.05,.24],[split ? .43 : .19,.09,.44]];
  const rock=shoulder.map(([x,z,h])=>corner(w*x,d*z,9+(depth-9)*h));
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    const a=rock[2*i],b=rock[2*i+1],c=rock[2*j];
    face([ring[i],a,b],shade(.88));
    face([ring[i],b,ring[j]],shade(1.12));
    face([ring[j],b,c],shade(1.4));
  }
  function point(loop,x,z,h){
    const apex=corner(w*x,d*z,h);
    for(let i=0;i<loop.length;i++){
      face([loop[i],apex,loop[(i+1)%loop.length]],shade(i%2 ? .83 : .57));
    }
  }
  if(split){
    // The skipping stone alone has two tips, joined along a diagonal cleft.
    point([rock[7],...rock.slice(0,4)],.31,.52,depth);
    point(rock.slice(3),.77,.42,depth*.75);
  }else{
    point(rock,tip,.46,depth);
  }
}
