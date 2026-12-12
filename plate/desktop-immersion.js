// Windows title only. Every pass uses the original model matrices, geometry,
// perspective and transparency. The display cells exist only on lit fragments.
import {centerBufferSize,readFieldRadii,centerPitchAt} from './plate-display.js';

export function introBuffer(w,h,dpr,height,limit) {
  if (!(w>0 && h>0 && dpr>0)) return null;
  const scale=height ? Math.min(height/Math.min(w,h),height*16/9/Math.max(w,h)) : dpr;
  const width=Math.round(w*scale), pixels=Math.round(h*scale);
  if (Math.max(width,pixels)>limit || width*pixels>7680*4320) return null;
  return {width,height:pixels};
}

// Adjacent grids blend, never slide under the object. The final grid is
// the native scene itself. No full-resolution postprocess or 8K copy.
export function grids(w,h) {
  const coarse=centerBufferSize(w,h);
  const pitch=Math.max(w/coarse.width,h/coarse.height);
  const levels=Math.floor(Math.log2(pitch)+1e-6);
  const sizes=[];
  for(let i=0;i<levels;i++){
    const step=Math.pow(pitch,1-i/levels);
    sizes.push({width:Math.round(w/step),height:Math.round(h/step),step});
  }
  return {sizes,pitch,levels};
}

export function gridAt(distance,radii,grid) {
  if(!grid.levels || distance<=radii.center) return 0;
  if(distance>=radii.outer) return grid.levels;
  const pitch=centerPitchAt(grid.pitch,(distance-radii.center)/(radii.outer-radii.center));
  return grid.levels*(1-Math.log(pitch)/Math.log(grid.pitch));
}

// Share each fragment between two neighbouring rasters. View space preserves
// perspective-correct depths along a single edge straddling either rim.
function bindDistance(material,uniforms){
  const original=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'/desktop-immersion';
  material.onBeforeCompile=function(program,renderer){
    original.call(this,program,renderer);
    Object.assign(program.uniforms,uniforms);
    program.vertexShader='varying vec3 eyePoint;\n'+program.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\neyePoint=mvPosition.xyz;');
    program.fragmentShader='varying vec3 eyePoint; uniform vec4 field; uniform float level;\n'+
      program.fragmentShader.replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        float f=clamp((length(eyePoint)-field.x)*field.y,0.,1.);
        if(level<0.){
          if(f>0.) discard;
        }else{
          if(f<=0.) discard;
          float grid=log2(1.+field.z*f)*field.w;
          float weight=1.-abs(level-grid);
          if(weight<=0.) discard;
          diffuseColor.a*=weight;
        }
      `);
  };
  material.needsUpdate=true;
  return ()=>{
    material.onBeforeCompile=original;
    delete material.customProgramCacheKey;
    material.needsUpdate=true;
  };
}

const lights=`
  uniform sampler2D cells,previous;
  uniform vec2 raster;
  uniform float subpixels,carry;
  varying vec2 screen;
  void main(){
    vec2 pixel=screen*raster;
    vec2 phase=fract(pixel)-.5;
    vec2 centre=floor(pixel)+.5;
    // A soft shoulder between cells preserves energy as a thin line moves
    // across a cell boundary. Linear texture sampling supplies four neighbours.
    vec2 blend=phase*(.54+1.84*phase*phase);
    vec2 uv=(centre+blend)/raster;
    vec4 light=texture2D(cells,uv);
    // Retain one sample of the same lit cell. Fast spins leave no detached
    // copy of the wire and a long frame naturally clears the previous sample.
    if(carry>0. && light.a>0.){
      vec4 last=texture2D(previous,uv);
      light=mix(light,last,carry*min(1.,4.*last.a));
    }
    if(subpixels>0.){
      // Three overlapping phosphor lobes per cell. Stagger successive rows
      // by half a triad. Quadratics avoid a lookup table or a blur pyramid.
      float shift=.5*mod(floor(pixel.y),2.);
      vec3 x=fract(pixel.x+shift-vec3(1./6.,.5,5./6.)+.5)-.5;
      vec3 lobe=max(vec3(0.),1.-x*x*15.);
      float beam=1.-phase.y*phase.y*2.2;
      vec3 power=(.54+1.32*lobe)*beam;
      // A single broader footprint spreads light onto adjacent cells only.
      vec2 offset=sign(phase)*.64/raster;
      vec4 adjacent=.5*(texture2D(cells,uv+vec2(offset.x,0.))+
                         texture2D(cells,uv+vec2(0.,offset.y)));
      light=mix(light,adjacent,.20*subpixels);
      light.rgb*=mix(vec3(1.),power,subpixels);
    }
    if(light.a<=0.)discard;
    gl_FragColor=light;
  }
`;

export function createDesktopImmersion(T,renderer,camera,artifacts,requestedHeight){
  const canvas=renderer.domElement,gl=renderer.getContext();
  const ceiling=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),renderer.capabilities.maxTextureSize);
  const uniforms={field:{value:new T.Vector4()},level:{value:0}};
  const entries=[],targets=new Map(),sphere=new T.Sphere();
  let radii,grid,reason='',active=false,ready=false,previous=null;
  const screenScene=new T.Scene(),lens=new T.Camera();
  const display=new T.ShaderMaterial({
    uniforms:{cells:{value:null},previous:{value:null},carry:{value:0},
      raster:{value:new T.Vector2()},subpixels:{value:0}},
    transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 screen; void main(){screen=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:lights
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),display);
  quad.frustumCulled=false;
  screenScene.add(quad);
  const clear=new T.Color(),eye=new T.Vector3();
  function release(){
    for(const target of targets.values())target.dispose();
    targets.clear();
    previous?.dispose();previous=null;
    display.uniforms.previous.value=null;
    display.uniforms.cells.value=null;
  }
  function unbind(){
    for(const entry of entries){
      entry.object.layers.mask=entry.layers;
      entry.undo?.();
    }
    entries.length=0;
    release();
    active=false;
  }
  function fallback(why){
    reason=why;
    unbind();
    canvas.dataset.immersion='original';
    delete canvas.dataset.center;
    canvas.dataset.fallback=why;
  }
  function resize(w,h,dpr){
    if(reason) return false;
    const size=introBuffer(w,h,dpr,requestedHeight,ceiling);
    if(!size || !renderer.capabilities.isWebGL2 || gl.getParameter(gl.MAX_SAMPLES)<2){
      fallback('limits');
      return false;
    }
    if(canvas.width!==size.width || canvas.height!==size.height){
      release();
      renderer.setDrawingBufferSize(size.width,size.height,1);
    }
    canvas.style.width=w+'px';
    canvas.style.height=h+'px';
    if(gl.drawingBufferWidth!==size.width || gl.drawingBufferHeight!==size.height){
      fallback('allocation');
      return false;
    }
    grid=grids(size.width,size.height);
    radii=readFieldRadii();
    if(grid.levels>0) {
      uniforms.field.value.set(radii.center,1/(radii.outer-radii.center),grid.pitch-1,
        grid.levels/Math.log2(grid.pitch));
      if(!entries.length) for(const artifact of artifacts)artifact.traverse(object=>{
        const material=object.material;
        if(!material?.visible || !object.geometry) return;
        if(!object.geometry.boundingSphere)object.geometry.computeBoundingSphere();
        entries.push({object,layers:object.layers.mask,undo:null});
      });
    }else unbind();
    ready=true;
    active=true;
    canvas.dataset.immersion=grid.levels?'subpixels':'native';
    canvas.dataset.center=grid.levels?grid.sizes[0].width+'x'+grid.sizes[0].height:'native';
    return true;
  }
  function targetFor(i){
    const {width,height}=grid.sizes[Math.max(0,i)];
    let target=targets.get(i);
    if(i<0 && previous && (previous.width!==width || previous.height!==height)){
      previous.dispose();previous=null;
    }
    let allocated=false;
    if(target && (target.width!==width || target.height!==height)){
      target.dispose();target=null;
    }
    if(!target){
      target=new T.WebGLMultisampleRenderTarget(width,height,{
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false
      });
      target.samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
      target.texture.generateMipmaps=false;
      targets.set(i,target);
      allocated=true;
    }
    renderer.setRenderTarget(target);
    if(allocated && gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete light raster');
    return target;
  }
  function draw(scene,hud,delta){
    if(!active || !grid.levels)return false;
    const autoClear=renderer.autoClear,mask=camera.layers.mask,showHud=hud.visible;
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    scene.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    const used=new Set();
    for(const entry of entries){
      const {object}=entry;
      sphere.copy(object.geometry.boundingSphere).applyMatrix4(object.matrixWorld);
      const d=sphere.center.distanceTo(eye);
      // Level -1 is the luminous Center. Level 0 starts the Donut at the
      // identical pitch, with no phosphor mask even on a spanning triangle.
      entry.low=d-sphere.radius<=radii.center?-1:Math.floor(gridAt(d-sphere.radius,radii,grid));
      entry.high=d+sphere.radius<=radii.center?-1:Math.ceil(gridAt(d+sphere.radius,radii,grid));
      // Once the complete object clears the outer rim, even a weight of
      // 0.99999994 can round a blended channel differently. Use the exact
      // stock program, including its native transparency and depth rules.
      if(entry.low===grid.levels){
        entry.undo?.();
        entry.undo=null;
      }else if(!entry.undo){
        entry.undo=bindDistance(object.material,uniforms);
      }
      for(let i=entry.low;i<=entry.high;i++)used.add(i);
    }
    if(used.size===1 && used.has(grid.levels)){
      if(targets.size || previous)release();
      return false;
    }
    try{
      // Render far objects with the original scene. Keep lights on the
      // original layer even while the foreground materials move between passes.
      function select(i){
        uniforms.level.value=i;
        for(const {object,low,high,layers} of entries){
          object.layers.mask=i>=low && i<=high ? (i===grid.levels?layers:2) : 0;
        }
      }
      hud.visible=false;
      select(grid.levels);
      renderer.render(scene,camera);
      for(const [i,target] of targets)if(!used.has(i)){
        target.dispose();targets.delete(i);
      }
      if(!used.has(-1) && previous){previous.dispose();previous=null;}
      for(let i=grid.levels-1;i>=-1;i--){
        if(!used.has(i))continue;
        select(i);
        camera.layers.mask=2;
        const target=targetFor(i);
        renderer.setClearColor(0,0);
        renderer.autoClear=true;
        renderer.render(scene,camera);
        renderer.setRenderTarget(null);
        renderer.autoClear=false;
        display.uniforms.cells.value=target.texture;
        display.uniforms.previous.value=i<0 && previous?previous.texture:target.texture;
        display.uniforms.carry.value=i<0 && previous?Math.min(.5,Math.exp(-delta*120)):0;
        display.uniforms.raster.value.set(target.width,target.height);
        // Suppress unresolved stripes rather than aliasing them onto the display.
        display.uniforms.subpixels.value=i<0?T.MathUtils.smoothstep(grid.pitch,2,6):0;
        renderer.render(screenScene,lens);
        if(i<0){
          targets.delete(i);
          if(previous)targets.set(i,previous);
          previous=target;
        }
      }
      if(showHud){
        // The diagnostic buttons keep their own native, unfiltered materials.
        renderer.autoClear=false;
        hud.visible=true;
        const layers=[];
        hud.traverse(object=>{layers.push([object,object.layers.mask]);object.layers.mask=4;});
        camera.layers.mask=4;
        try{renderer.render(scene,camera);}
        finally{for(const [object,value] of layers)object.layers.mask=value;}
      }
      return true;
    }catch(error){
      console.warn('Desktop light pass unavailable.',error);
      fallback('render');
      return false;
    }finally{
      renderer.setRenderTarget(null);
      renderer.autoClear=autoClear;
      renderer.setClearColor(clear,alpha);
      hud.visible=showHud;
      camera.layers.mask=mask;
      for(const {object,layers} of entries)object.layers.mask=layers;
    }
  }
  function suspend(){
    if(!ready)return;
    active=false;
    release();
    // An 8K title must not reserve a multisampled 8K buffer during gameplay.
    renderer.setDrawingBufferSize(1,1,1);
  }
  canvas.addEventListener('webglcontextlost',()=>fallback('context'),{once:true});
  return {draw,resize,fallback,suspend,get enhanced(){return active;}};
}
