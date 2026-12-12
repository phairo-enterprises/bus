// The close eye is the original transparent sphere. Intersect its internal
// facets at the same projected 64-step coordinates as the reduced portraits.
// No image upload, extra draw, depth write or second layer of transparency.
const decimal=value=>Number.isInteger(value)?value+'.0':String(value);
const vec=values=>`vec${values.length}(${values.map(decimal).join(',')})`;
const rgb=hex=>`(${vec([hex>>16,(hex>>8)&255,hex&255])}/255.0)`;

const triangle=`
void marbleFace(vec2 xy,vec3 a,vec3 b,vec3 c,vec3 color,inout vec4 hit){
  vec3 e=b-a,f=c-a;
  vec2 delta=xy-a.xy;
  float det=e.x*f.y-e.y*f.x;
  bool valid=det!=0.0 && abs(det)>=9.765625e-11;
  vec2 uv=vec2(delta.x*f.y-delta.y*f.x,delta.y*e.x-delta.x*e.y)/(valid?det:1.0);
  float z=a.z+uv.x*e.z+uv.y*f.z;
  bool inside=valid && all(greaterThanEqual(vec3(uv,1.0-(uv.x+uv.y)),vec3(0.0)));
  hit=inside && z>hit.a ? vec4(color,z) : hit;
}
`;
function crystalFaces(triangles){
  return triangles.map(([a,b,c,color])=>
    `marbleFace(xy,marbleView*${vec(a)},marbleView*${vec(b)},marbleView*${vec(c)},${rgb(color)},hit);`).join('\n');
}

// Small WebGL 1 implementations can expose as few as 16 fragment vectors.
// Use constants for the profile and palette without adding a sampler.
function constantTable(name,values){
  return name+'(int index){return '+values.map((v,i)=>i===values.length-1?v:'index=='+i+'?'+v+':').join('')+';}';
}
function geometrySource(pattern,bands,modern,bounded,crystal){
  if(pattern==='crystal' && !bounded)return ['',crystalFaces(crystal)];
  const size=(n,axis)=>modern?'marbleCount.'+axis:String(n);
  const count='uniform ivec2 marbleCount;';
  const stop=(idx,axis)=>modern?'':'if('+idx+'>=marbleCount.'+axis+')break;';
  if(pattern==='crystal')return [`${count}
    uniform vec3 marbleRing[24];
    uniform vec3 marbleColors[8];`,`
    for(int i=0;i<${size(8,'x')};i++){
      ${stop('i','x')}
      marbleFace(xy,marbleView*marbleRing[i*3],marbleView*marbleRing[i*3+1],
        marbleView*marbleRing[i*3+2],marbleColors[i],hit);
    }`];
  if(!bands.length)return ['',''];
  const {colors,profile,turns,offset}=bands[0],rows=36*bands.length;
  const at=index=>bounded?'marbleProfile['+index+']':'marbleProfile('+index+')';
  const uniform=`${count}
    ${bounded?`uniform vec2 marbleProfile[${profile.length}];
    uniform vec3 marbleColors[${colors.length*bands.length}];
    uniform vec3 marbleRing[37];
    uniform vec4 marbleBounds[${rows}];`:`
    ${constantTable('vec2 marbleProfile',profile.map(vec))}
    ${constantTable('vec3 marbleColors',bands.flatMap(b=>b.colors.map(rgb)))}
    vec3 marbleHoop(float i){
      float u=i/36.0,y=(2.0*u-1.0)*0.89;
      float a=(u-0.5)*${decimal(turns*2*Math.PI)}+${decimal(offset)};
      float r=sqrt(1.0-y*y);
      return vec3(r*cos(a),y,r*sin(a));
    }`}`;
  const turn=bands.length>1;
  const index=turn?'(row-36*(row/36))':'row';
  const hoop=slot=>bounded?`marbleRing[${slot}]`:`marbleHoop(float(${slot}))`;
  const color=turn?'face/2+3*(row/36)':'face/2';
  const body=`
    for(int row=0;row<${size(rows,'x')};row++){
      ${stop('row','x')}
      ${bounded?`if(any(lessThan(vec4(xy,-xy),marbleBounds[row])))continue;`:''}
      float direction=${turn?'row<36?1.0:-1.0':'1.0'};
      vec3 p=${hoop(index)},q=${hoop(index+'+1')};
      vec3 A=p.y*marbleView[1],B=q.y*marbleView[1];
      vec3 X=direction*(p.x*marbleView[0]+p.z*marbleView[2]);
      vec3 Z=direction*(p.x*marbleView[2]-p.z*marbleView[0]);
      vec3 U=direction*(q.x*marbleView[0]+q.z*marbleView[2]);
      vec3 V=direction*(q.x*marbleView[2]-q.z*marbleView[0]);
      vec2 first=${at('0')};
      vec3 a=A+first.x*X+first.y*Z;
      vec3 b=B+first.x*U+first.y*V;
      for(int face=0;face<${size(2*colors.length,'y')};face++){
        ${stop('face','y')}
        vec2 point=${at('face/2+1')};
        vec3 c=A+point.x*X+point.y*Z,d=B+point.x*U+point.y*V;
        vec3 ink=${bounded?'marbleColors['+color+']':'marbleColors('+color+')'};
        bool upper=face-2*(face/2)==1;
        marbleFace(xy,upper?b:a,upper?d:c,upper?c:b,ink,hit);
        if(upper){a=c;b=d;}
      }
    }`;
  return [uniform,body];
}

function shaderSource(pattern,modern,bounded,{ribbons,facets,shadow,shine}){
  const crystal=pattern==='crystal',interior=Boolean(facets[pattern]);
  const bands=ribbons.filter(r=>r.finish===pattern);
  const [extra,faces]=geometrySource(pattern,bands,modern,bounded,facets[pattern]);
  return `
  varying vec2 vMarbleUV;
  uniform vec4 marbleSpin;
  uniform vec4 marbleMarker;
  uniform vec2 marbleTrail;
  ${interior?`uniform mat3 marbleView;
  uniform vec4 marbleLight;
  ${extra}
  ${triangle}`:''}
  vec4 marblePigment(vec2 uv){
    vec2 xy=(clamp(floor(uv*64.0),0.0,63.0)-31.5)/32.0;
    float r2=dot(xy,xy);
    vec3 shadowInk=${rgb(shadow)},highlightInk=${rgb(shine)};
    vec3 ink=shadowInk;
    float amount=0.0;
    if(marbleSpin.z>=0.0 && r2>0.36 && r2<1.0){
      vec2 p=vec2(dot(marbleSpin.xy,xy),marbleSpin.x*xy.y-marbleSpin.y*xy.x);
      float radius=sqrt(r2),edge=abs(radius-0.81),width=marbleTrail.y;
      vec2 t=p-marbleMarker.zw;
      float tip=dot(t,t);
      bool arc=marbleSpin.z>0.0 && dot(p,marbleMarker.xy)>=-radius*marbleMarker.y;
      bool trail=p.x<0.0 && -p.y>radius*marbleTrail.x;
      if(tip<(width+0.07)*(width+0.07) || ((arc || trail) && edge<width+0.04)){
        bool atTip=tip<(width+0.035)*(width+0.035);
        bool streak=edge<width && (arc || trail);
        amount=atTip || !streak ? 1.0 : arc ? 0.72+0.28*marbleSpin.w : marbleSpin.w;
        return vec4(atTip || streak ? highlightInk : shadowInk,floor(amount*255.0+0.5)/255.0);
      }
    }
    ${interior?`
    float z=sqrt(max(0.0,1.0-r2));
    float facing=dot(vec3(xy,z),marbleLight.xyz);
    float reflection=(facing+z)/marbleLight.w;
    if(reflection>0.976 || (r2>0.74 && r2<0.84 && facing< -0.69)){
      ink=highlightInk;amount=reflection>0.991?0.98:0.53;
    }else{
      vec4 hit=vec4(0.0,0.0,0.0,-1.0);
      ${faces}
      if(hit.a> -1.0){
        ink=hit.rgb;amount=${crystal?'0.91':'0.74+0.26*hit.a'};
      }else amount=0.49*(1.0-z)+0.24*max(0.0,0.48-facing);
    }`:''}
    return vec4(ink,floor(amount*255.0+0.5)/255.0);
  }
  `;
}

// Bound a whole span of the profile. Linear interpolation keeps the two
// triangle windings inside the projected rectangle even when edge-on.
function boundRows(ribbon,m,boxes,start){
  let left,top,right,bottom;
  for(let i=0;i<ribbon.rows.length;i++){
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const [x,y,z] of ribbon.rows[i]){
      const u=m[0]*x+m[3]*y+m[6]*z,v=m[1]*x+m[4]*y+m[7]*z;
      x0=Math.min(x0,u);x1=Math.max(x1,u);
      y0=Math.min(y0,v);y1=Math.max(y1,v);
    }
    if(i){
      boxes[start++]=Math.min(left,x0)-1e-6;boxes[start++]=Math.min(top,y0)-1e-6;
      boxes[start++]= -Math.max(right,x1)-1e-6;boxes[start++]= -Math.max(bottom,y1)-1e-6;
    }
    left=x0;top=y0;right=x1;bottom=y1;
  }
}

export function installShellPigment(T,material,art){
  const {ribbons}=art,boxes=new Float32Array(2*36*4),single=boxes.subarray(0,36*4);
  const view=new Float32Array(9),spin=new T.Vector4(),marker=new T.Vector4();
  const light=new T.Vector4(),trail=new T.Vector2();
  const shades=colors=>new Float32Array(colors.flatMap(ink=>[ink>>16,(ink>>8)&255,ink&255].map(c=>c/255)));
  const palette={};
  for(const finish of ['glass','spiral']){
    const bands=ribbons.filter(r=>r.finish===finish);
    palette[finish]={colors:shades(bands.flatMap(r=>r.colors)),profile:new Float32Array(bands[0].profile.flat()),
      count:new Int32Array([bands.length*36,2*bands[0].colors.length]),ring:bands[0].ring};
  }
  palette.crystal={colors:shades(art.facets.crystal.map(row=>row[3])),
    ring:new Float32Array(art.facets.crystal.flatMap(row=>row.slice(0,3).flat())),
    count:new Int32Array([8,0])};
  const uniforms={
    marbleCount:{value:null},marbleProfile:{value:null},marbleColors:{value:null},
    marbleView:{value:view},marbleSpin:{value:spin},marbleMarker:{value:marker},
    marbleTrail:{value:trail},marbleLight:{value:light},
    marbleRing:{value:null},marbleBounds:{value:null}
  };
  let pattern=null;
  material.customProgramCacheKey=()=>'max/marble/'+pattern;
  material.onBeforeCompile=(shader,renderer)=>{
    // The r128 program cache reuses the last compiled uniform dictionary
    // across variants of a material. Store the shared bindings on every path.
    Object.assign(shader.uniforms,uniforms);
    if(!pattern)return;
    const caps=renderer?.capabilities;
    const bounded=caps?.maxFragmentUniforms>=224;
    shader.vertexShader='varying vec2 vMarbleUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      'vMarbleUV=vec2(.5)+vec2(.5,-.5)*normalize(normalMatrix*normal).xy;');
    shader.fragmentShader=shaderSource(pattern,caps?.isWebGL2,bounded,art)+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 marble=marblePigment(vMarbleUV);
      diffuseColor.rgb=mix(diffuseColor.rgb,marble.rgb,marble.a);`);
  };
  return (finish,angle,phase,speed,m,orient)=>{
    if(pattern!==finish){pattern=finish;material.needsUpdate=true;}
    if(!finish)return;
    const c=Math.cos(angle),s=Math.sin(angle),a=Math.PI*(phase??0);
    spin.set(c,s,phase??-1,speed);
    marker.set(Math.sin(a),-Math.cos(a),.81*Math.sin(2*a),-.81*Math.cos(2*a));
    trail.set(Math.cos(speed*Math.PI/2),.045+.075*speed);
    if(!orient || finish==='plain')return;
    for(let i=0;i<3;i++){
      const j=i*4,sign=i===1?-1:1;
      view[i]=sign*(c*m[j]+s*m[j+2]);
      view[i+3]=sign*m[j+1];
      view[i+6]=sign*(c*m[j+2]-s*m[j]);
      light.setComponent(i,sign*(-.35*m[j]+m[j+1]+.65*m[j+2])/Math.sqrt(1.545));
    }
    light.w=Math.sqrt(Math.max(1e-6,2+2*light.z));
    const shape=palette[finish];
    uniforms.marbleCount.value=shape.count;
    uniforms.marbleProfile.value=shape.profile;
    uniforms.marbleColors.value=shape.colors;
    uniforms.marbleRing.value=shape.ring;
    if(finish!=='crystal'){
      let band=0;
      for(const ribbon of ribbons)if(ribbon.finish===finish){
        boundRows(ribbon,view,boxes,band++*36*4);
      }
      uniforms.marbleBounds.value=band===1?single:boxes;
    }
  };
}
