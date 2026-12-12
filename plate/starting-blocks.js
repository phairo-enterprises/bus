import {arcadeColors} from './arcade-palette.js';
import {locusNumberGeometry} from './locus-number-geometry.js';

// Permanent survey fixtures. The actor's standing point includes body clearance
// on a slope. Only the measured face under the center locates the mark.
export function mountStartingBlocks(T,stage,own,seats){
  if(!seats?.length)return;
  const positions=[],colors=[],indices=[];
  const ink=new T.Color(arcadeColors.wire);
  const center=new T.Vector3(),up=new T.Vector3(),ahead=new T.Vector3(),right=new T.Vector3();
  const point=new T.Vector3();
  function vector(out,[x,y,z]){return out.set(x,-y,z);}
  function vertex(x,y,height,light){
    point.copy(center).addScaledVector(right,x).addScaledVector(ahead,y).addScaledVector(up,height);
    positions.push(point.x,point.y,point.z);
    colors.push(ink.r*light,ink.g*light,ink.b*light);
  }
  for(const seat of seats){
    vector(center,seat.surface);
    vector(up,seat.normal).normalize();
    vector(ahead,seat.forward);
    right.crossVectors(ahead,up).normalize();
    ahead.crossVectors(up,right);
    const halfX=seat.width/2,halfY=seat.depth/2;
    // The court's existing 1.5-unit divider height and two facet shades.
    // Both edges meet the actual support. No cap spans the inside of the rim.
    const rise=1.5,lip=2*rise;
    function ring(inset,height,light){
      const x=halfX-inset,y=halfY-inset;
      vertex(-x,-y,height,light);vertex(x,-y,height,light);
      vertex(x,y,height,light);vertex(-x,y,height,light);
    }
    function band(start,end,h0,h1,light){
      const offset=positions.length/3;
      ring(start,h0,light);ring(end,h1,light);
      for(let i=0;i<4;i++){
        const a=offset+i,b=offset+(i+1)%4;
        indices.push(a,b,b+4,a,b+4,a+4);
      }
    }
    band(0,rise,0,rise,.75);
    band(rise,lip,rise,0,.58);
    // 100 spans 17 cells plus one clear cell on either side. Match cell size
    // across equally sized places, including the single-digit front row.
    const cell=Math.min((seat.width-2*lip)/19,(seat.depth-2*lip)/9);
    const number=locusNumberGeometry(seat.number),offset=positions.length/3;
    const halfInk=(number.advance-1/7)/2;
    for(let i=0;i<number.positions.length;i+=2){
      vertex((number.positions[i]-halfInk)*7*cell,(number.positions[i+1]-.5)*7*cell,.35,1);
    }
    for(const i of number.indices)indices.push(offset+i);
  }
  const shape=own(new T.BufferGeometry());
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  shape.setIndex(indices);
  shape.computeVertexNormals();shape.computeBoundingSphere();
  const mesh=new T.Mesh(shape,own(new T.MeshBasicMaterial({vertexColors:true})));
  mesh.name='Starting blocks';
  mesh.userData.staticGround=true;
  stage.add(mesh);
  return mesh;
}
