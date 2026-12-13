import {locusNumberGeometry} from './locus-number-geometry.js';

// Give each true edge one zero-distance channel at both endpoints. Edges
// touching opposite ends of an internal side cannot share that channel.
// Interpolation therefore crosses diagonals continuously, without inking them.
function contourDigit(digit){
  const {positions,indices}=locusNumberGeometry(digit || 10);
  // Zero is the second contour in 10. Only numbers 1–100 are valid inputs.
  const prefix=digit?null:locusNumberGeometry(1),start=prefix?prefix.positions.length/2:0;
  const xy=positions.slice(start*2).map(n=>Math.round(n*7));
  const count=xy.length/2,faces=indices.slice(prefix?.indices.length??0).map(n=>n-start);
  const key=(a,b)=>Math.min(a,b)*count+Math.max(a,b);
  const sides=new Map(),pairs=new Set();
  for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++){
    const a=faces[i+k],b=faces[i+(k+1)%3],id=key(a,b);
    pairs.add(id);
    if(!sides.delete(id))sides.set(id,{a,b,neighbors:[]});
  }
  function field(axis){
    const edges=[...sides.values()].filter(({a,b})=>xy[2*a+axis]===xy[2*b+axis]);
    const boundary=new Set(edges.map(e=>key(e.a,e.b)));
    const conflict=(a,b)=>pairs.has(key(a,b)) && !boundary.has(key(a,b));
    for(let i=0;i<edges.length;i++)for(let j=0;j<i;j++){
      const p=edges[i],q=edges[j];
      if(conflict(p.a,q.a)||conflict(p.a,q.b)||conflict(p.b,q.a)||conflict(p.b,q.b)){
        p.neighbors.push(q);q.neighbors.push(p);
      }
    }
    edges.sort((a,b)=>b.neighbors.length-a.neighbors.length);
    for(const edge of edges){
      let used=0;
      for(const next of edge.neighbors)if(next.channel!=null)used|=1<<next.channel;
      let channel=0;
      while(used & 1<<channel)channel++;
      if(channel>=4)return;
      edge.channel=channel;
    }
    // Store squared distances in the original integer cell coordinates.
    const out=new Uint8Array(count*4).fill(255);
    for(let i=0;i<count;i++)for(const {a,b,channel} of edges){
      const dx=xy[2*i+axis]-xy[2*a+axis];
      const y=xy[2*i+1-axis],p=xy[2*a+1-axis],q=xy[2*b+1-axis];
      const dy=Math.max(0,Math.min(p,q)-y,y-Math.max(p,q));
      const offset=4*i+channel;
      out[offset]=Math.min(out[offset],dx*dx+dy*dy);
    }
    return out;
  }
  return {xy,count,faces,x:field(0),y:field(1)};
}

export const startingStyles=new WeakMap();
export function startingDistances(T,geometry,ends,seats){
  const position=geometry.attributes.position,index=geometry.index?.array;
  if(!position || !index || !seats?.length || seats.length!==ends.length || position.count<16*ends.length)return;
  const points=new Float32Array(position.count*4),x=new Uint8Array(points.length),y=new Uint8Array(points.length);
  const digits=[],pt=i=>new T.Vector3().fromBufferAttribute(position,i);
  let next=0;
  for(let n=0;n<ends.length;n++){
    const base=next,origin=pt(base),u=pt(base+1).sub(origin),v=pt(base+3).sub(origin);
    const w=u.length()/2,h=v.length()/2,inner=pt(base+12).sub(origin);
    const xInset=inner.dot(u.normalize()),yInset=inner.dot(v.normalize());
    if(!(xInset>0 && yInset>0))return;
    for(let j=0;j<16;j++){
      const p=pt(next).sub(origin);
      points.set([(p.dot(u)-w)/xInset,(p.dot(v)-h)/yInset,w/xInset,h/yInset],4*next++);
    }
    // The two beveled bands precede the glyphs. Only accept the registered
    // triangle layout. Never infer marks from ordinary transparent panels.
    let offset=3*(ends[n-1]??0)+48;
    for(const char of String(seats[n].number)){
      const glyph=digits[+char]??=contourDigit(+char);
      if(!glyph.x || !glyph.y || next+glyph.count>position.count)return;
      for(const i of glyph.faces)if(index[offset++]!==next+i)return;
      x.set(glyph.x,next*4);y.set(glyph.y,next*4);
      for(let k=0;k<glyph.count;k++){
        points[4*next]=glyph.xy[2*k];points[4*next+1]=glyph.xy[2*k+1];next++;
      }
    }
    if(offset!==3*ends[n])return;
  }
  if(next===position.count)return {points,x,y};
}


// Use the same screen-pixel width and opacity as the depth outline. Only
// visible mark fragments can darken. No change to alpha or world depth.
export function addStartingOutline(shader,u,captured){
  Object.assign(shader.uniforms,{markEyes:u.eyes,markPitch:u.core,markRadius:u.radius,
    markFocal:u.focal,markStroke:u.stroke,markActive:u.markActive,markCaptured:captured});
  const vary='varying vec4 markPlane,markAlongX,markAlongY;\nvarying vec3 markView;\n';
  const projection='#include <project_vertex>';
  shader.vertexShader='attribute vec4 markLocal,markX,markY;\n'+vary+shader.vertexShader.replace(projection,
    projection+'\nmarkPlane=markLocal; markAlongX=sqrt(markX); markAlongY=sqrt(markY); markView=mvPosition.xyz;\n');
  const finish='#include <dithering_fragment>';
  const declarations=`
    uniform vec3 markEyes[2];
    uniform vec2 markPitch,markStroke;
    uniform float markFocal,markRadius;
    uniform bool markCaptured,markActive;
    float closestMark(vec4 v){return min(min(v.x,v.y),min(v.z,v.w));}
`;
  // Compute derivatives before any conditional rim, eye or floor discard.
  const measure=`
    vec2 markDx=dFdx(markPlane.xy),markDy=dFdy(markPlane.xy);
`;
  const apply=`
    if(markActive){
      vec2 fraction=clamp(vec2(distance(markView,markEyes[0]),distance(markView,markEyes[1]))/markRadius,0.,1.);
      vec2 pitchAt=markPitch/(1.+(markPitch-1.)*fraction);
      float pitch=max(pitchAt.x,pitchAt.y);
      float width=min(markStroke.y,markStroke.x*pitch)*min(1.,markFocal/-markView.z);
      vec2 delta=markCaptured?centerSourceStep:vec2(1.);
      vec2 dx=markDx/delta.x,dy=markDy/delta.y;
      vec2 units=sqrt(dx*dx+dy*dy);
      if(all(greaterThan(units,vec2(0.)))){
        float d;
        if(markPlane.z>0.){
          vec2 margin=markPlane.zw-abs(markPlane.xy);
          vec2 outerEdge=margin/units,innerEdge=(1.-margin)/units;
          d=min(min(outerEdge.x,outerEdge.y),max(innerEdge.x,innerEdge.y));
        }else{
          d=min(closestMark(markAlongX)/units.x,closestMark(markAlongY)/units.y);
        }
        float span=markCaptured?centerCellSize(pitch):1.;
        float ink=clamp(.5+(width-d)/span,0.,min(1.,width/span));
        gl_FragColor.rgb*=1.-.72*ink;
      }
    }
`;
  shader.fragmentShader=vary+declarations+shader.fragmentShader
    .replace(/\bvoid\s+main\s*\(\s*(?:void\s*)?\s*\)\s*\{/,main=>main+measure)
    .replace(finish,finish+apply);
}
