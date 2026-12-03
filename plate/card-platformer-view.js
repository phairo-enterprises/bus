const colors=[0x08101c,0x233348,0x4c596b,0x9aabc0,0x315d4a,0x65ad78,
  0x987044,0xd4ad51,0xa84748,0xef7b72,0x3d7d92,0x76c6df];
const sphereRadius=640;

// These are the original MAX platformer proxies. Every rectangle here has
// already been projected for the current recipient by the platformer owner.
const vertexShader=`
varying vec2 p;
void main(){
  p=uv*2.0-1.0;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;
const fragmentShader=`
precision mediump float;
varying vec2 p;
uniform vec3 indexedPalette[12];
uniform int baseColorID;
uniform int shadeColorID;
uniform float roundShape;
uniform float memorySkin;
vec3 lookupColor(int id){
  vec3 value=indexedPalette[0];
  for(int i=0;i<12;i++){if(i==id)value=indexedPalette[i];}
  return value;
}
void main(){
  if(roundShape>0.5 && dot(p,p)>1.0)discard;
  if(memorySkin>0.5 && mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),4.0)<1.0)discard;
  vec3 c=roundShape>0.5 && p.x+p.y<0.0?lookupColor(shadeColorID):lookupColor(baseColorID);
  gl_FragColor=vec4(c,1.0);
}`;

export function platformerCamera(observer,firstPerson){
  const self=observer.strawman,units=Number(observer.presentation.unitsPerPixel);
  const x=(Number(self.x)+Number(self.w)/2)/units,y=-(Number(self.y)+Number(self.h)/2)/units;
  const facing=observer.perception.projection.self.facing==='left'?-1:1;
  return {x,y,units,facing,eyeY:firstPerson?y+Number(observer.presentation.bodyHeight)/units*.35:y+60};
}

export function createPlatformerView(canvas){
  const T=globalThis.THREE;
  if(!T?.WebGLRenderer)return null;
  let renderer;
  try {renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false});}catch{return null;}
  renderer.setPixelRatio(1);renderer.setSize(canvas.width,canvas.height,false);
  const layers={far:new T.Scene(),mid:new T.Scene(),near:new T.Scene()};
  layers.far.background=new T.Color(colors[0]);
  const camera=new T.PerspectiveCamera(65,canvas.width/canvas.height,.05,3000);
  const palette=colors.map(color=>new T.Color(color)),materials=new Map(),meshes=new Map();
  const triangle=new T.BufferGeometry(),quad=new T.PlaneGeometry(2,2);
  triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  triangle.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2));
  const cone=new T.BufferGeometry(),points=new T.Float32BufferAttribute(Array(9).fill(0),3);
  cone.setAttribute('position',points);
  const coneSkin=new T.MeshBasicMaterial({color:palette[1],side:T.DoubleSide,toneMapped:false,fog:false,blending:T.NoBlending});
  const marker=new T.Mesh(cone,coneSkin);marker.frustumCulled=false;layers.near.add(marker);
  function skin(index,remembered,round){
    const key=[index,remembered,round].join('/');
    if(!materials.has(key))materials.set(key,new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
      uniforms:{indexedPalette:{value:palette},baseColorID:{value:remembered?3:index},
        shadeColorID:{value:remembered?2:Math.max(0,index-1)},roundShape:{value:Number(round)},memorySkin:{value:Number(remembered)}},
      depthTest:true,depthWrite:true,toneMapped:false,fog:false,blending:T.NoBlending}));
    return materials.get(key);
  }
  let lastSignature=null,lastRecipient=null,lastActor=null,lastRoom=null,lastMode=null;
  function draw(observer,firstPerson){
    const {perception,strawman,controlledActor,roomId,recipient}=observer;
    if(!['a','b'].includes(recipient) || strawman.actorId!==controlledActor || perception.projection.self.id!==controlledActor)return;
    const signature=perception.relevantSignature;
    if(signature && lastSignature===signature && lastRecipient===recipient && lastActor===controlledActor &&
        lastRoom===roomId && lastMode===firstPerson)return;
    lastSignature=signature;lastRecipient=recipient;lastActor=controlledActor;lastRoom=roomId;lastMode=firstPerson;
    const {x,y,units,facing,eyeY}=platformerCamera(observer,firstPerson),projection=perception.projection;
    camera.position.set(x,eyeY,firstPerson?0:270);
    camera.up.set(0,1,0);camera.lookAt(firstPerson?x+facing*100:x,firstPerson?eyeY:y+20,0);
    camera.updateMatrixWorld(true);
    const visible=new Set();
    function add(r,kind,index){
      if(r.band==='outside' || r.phase==='respawning' || r.available===false)return;
      const far=r.band==='far',band=far?'far':r.band==='mid'?'mid':'near',round=kind!=='terrain'||far;
      if(far && r.status!=='current-visible')return;
      const id=kind+'/'+r.id,geometry=round?triangle:quad,material=skin(index,r.status==='remembered',round);
      let mesh=meshes.get(id);
      if(!mesh){mesh=new T.Mesh(geometry,material);meshes.set(id,mesh);}
      mesh.geometry=geometry;mesh.material=material;
      if(mesh.parent!==layers[band])layers[band].add(mesh);
      const width=Number(r.w)/units,height=Number(r.h)/units;
      let cx=Number(r.x)/units+width/2,cy=-Number(r.y)/units-height/2,cz=0;
      if(far){
        const dx=cx-x,dy=cy-y,d=Math.hypot(dx,dy,1);
        cx=x+dx/d*sphereRadius;cy=y+dy/d*sphereRadius;cz=-sphereRadius/d;
      }
      mesh.position.set(cx,cy,cz);mesh.scale.set(width/2,height/2,1);
      if(far)mesh.lookAt(x,y,0);else mesh.quaternion.copy(camera.quaternion);
      visible.add(id);
    }
    for(const r of projection.terrain)add(r,'terrain',r.sourceId?.startsWith('question')?7:5);
    for(const r of projection.dynamic)add(r,r.kind,r.kind==='pickup'||Number(r.starRemaining)>0?7:r.id==='peer:a'?9:11);
    if(!firstPerson)add({...strawman,id:'self',band:'near'},'peer',Number(strawman.starRemaining)>0?7:strawman.actorId==='a'?9:11);
    for(const [id,mesh] of meshes)if(!visible.has(id)){mesh.parent.remove(mesh);meshes.delete(id);}
    const vision=projection.vision,slope=Number(vision.slopeNumerator)/Number(vision.slopeDenominator);
    const dx=Number(vision.nearUnits)/units/Math.sqrt(1+slope*slope),dy=dx*slope;
    points.setXYZ(0,x,y,-2);points.setXYZ(1,x+facing*dx,y+dy,-2);points.setXYZ(2,x+facing*dx,y-dy,-2);
    points.needsUpdate=true;
    renderer.autoClear=true;renderer.render(layers.far,camera);
    renderer.clearDepth();renderer.autoClear=false;renderer.render(layers.mid,camera);renderer.render(layers.near,camera);
  }
  return {draw,dispose(){
    meshes.clear();triangle.dispose();quad.dispose();cone.dispose();coneSkin.dispose();
    for(const material of materials.values())material.dispose();
    renderer.dispose();renderer.forceContextLoss?.();
  }};
}
