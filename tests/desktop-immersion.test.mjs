import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {introBuffer,grids,gridAt,createDesktopImmersion} from '../plate/desktop-immersion.js';
import {readFieldRadii,centerRasterMode,setCenterRaster} from '../plate/plate-display.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('only the exact desktop launch hints select a hosted entrance buffer',async()=>{
  const source=await readFile(new URL('../cave-controls.js',import.meta.url),'utf8');
  const prefix=source.slice(0,source.indexOf('let pageSuspended'));
  const read=new Function('window','document','location','return '+prefix.slice(prefix.indexOf('(() =>'))+
    'return desktop ? desktopHeight : null;})();');
  function launch(url,legacy,top=true,immersion=true){
    const window={maxDesktopIntroHeight:legacy};
    window.top=top?window:{};
    const document={body:{classList:{contains:()=>immersion}},getElementById:()=>null};
    return read(window,document,new URL(url));
  }
  const site='https://backupstrats.com/';
  for(const height of [0,2160,4320]){
    assert.equal(launch(site+'#max-desktop='+height),height);
    assert.equal(launch('http://127.0.0.1:3181/',height),height);
  }
  for(const url of [site,site+'?max-desktop=2160',site+'#max-desktop=',site+'#max-desktop=1000',
      site+'#max-desktop=2160&max-desktop=4320',site+'plate/#max-desktop=2160',
      'https://example.org/#max-desktop=2160'])assert.equal(launch(url),null,url);
  assert.equal(launch(site+'#max-desktop=2160',undefined,false),null);
  assert.equal(launch(site+'#max-desktop=2160',undefined,true,false),null);
});

test('desktop output preserves aspect and CSS size across native, UHD and high-DPI windows',()=>{
  assert.deepEqual(introBuffer(1280,720,1,0,8192),{width:1280,height:720});
  assert.deepEqual(introBuffer(1280,720,1.5,0,8192),{width:1920,height:1080});
  assert.deepEqual(introBuffer(1280,720,2,2160,8192),{width:3840,height:2160});
  assert.deepEqual(introBuffer(1280,720,1.5,4320,8192),{width:7680,height:4320});
  assert.deepEqual(introBuffer(720,1280,1,4320,8192),{width:4320,height:7680});
  assert.deepEqual(introBuffer(1920,1200,1,4320,8192),{width:6912,height:4320});
  assert.deepEqual(introBuffer(1920,1000,1,4320,8192),{width:7680,height:4000});
  assert.equal(introBuffer(1280,720,1,4320,4096),null);
});

test('the same Center cells shrink only after the inner rim and reach native at the configured outer rim',t=>{
  const before=centerRasterMode();
  t.after(()=>setCenterRaster(before,false));
  setCenterRaster('standard',false);
  for(const [w,h,pitch] of [[1280,720,10/3],[3840,2160,10],[7680,4320,20]]){
    const grid=grids(w,h);
    assert.equal(grid.sizes[0].width,384);
    assert.equal(grid.sizes[0].height,216);
    assert.equal(grid.pitch,pitch);
    for(const radii of [readFieldRadii(),{center:8,outer:32}]){
      assert.equal(gridAt(radii.center/2,radii,grid),0);
      assert.equal(gridAt(radii.center,radii,grid),0);
      let last=0;
      for(let n=1;n<=100;n++){
        const level=gridAt(radii.center+(radii.outer-radii.center)*n/100,radii,grid);
        assert.ok(level>last && level<=grid.levels);
        last=level;
      }
      assert.equal(last,grid.levels);
      assert.equal(gridAt(100,radii,grid),grid.levels);
    }
  }
  setCenterRaster('native',false);
  assert.equal(grids(7680,4320).levels,0);
});

function setup(max=8192){
  const events={};
  const canvas={dataset:{},style:{},addEventListener(name,listener){events[name]=listener;}};
  const gl={MAX_SAMPLES:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?4:max,
    FRAMEBUFFER_COMPLETE:11,checkFramebufferStatus:()=>11};
  const camera=new T.PerspectiveCamera(75,16/9,.1,1000);
  const hud=new T.Group(),scene=new T.Scene(),artifact=new T.Group();
  scene.add(camera,artifact); camera.add(hud);
  const line=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(2,2,2)),new T.LineBasicMaterial({transparent:true,opacity:.5}));
  artifact.add(line);
  const initial=line.material.onBeforeCompile;
  const draws=[],released=new Set();
  const renderer={domElement:canvas,autoClear:true,getContext:()=>gl,capabilities:{maxTextureSize:max,isWebGL2:true},
    getClearAlpha:()=>1,getClearColor:()=>{},setClearColor(){},
    setDrawingBufferSize(w,h){canvas.width=gl.drawingBufferWidth=w;canvas.height=gl.drawingBufferHeight=h;},
    setRenderTarget(target){
      if(target && !target.tracked){
        target.tracked=true;
        target.addEventListener('dispose',()=>released.add(target));
      }
    },
    render(world){
      if(world!==scene){
        const u=world.children[0].material.uniforms;
        draws.push([u.raster.value.x,u.raster.value.y,u.subpixels.value,u.carry.value]);
      }
    }};
  const pass=createDesktopImmersion(T,renderer,camera,[artifact],4320);
  const draw=z=>{
    camera.position.z=z;draws.length=0;
    pass.draw(scene,hud,1/120);
    assert.equal(camera.position.z,z);
    assert.equal(camera.layers.mask,1);
    assert.equal(line.layers.mask,1);
    assert.equal(hud.visible,true);
    assert.equal(renderer.autoClear,true);
    return draws.slice();
  };
  return {pass,canvas,line,initial,draw,released,events,gl};
}

test('near light blending stays off the Donut, HUD and far background, including a single rim-crossing wire',()=>{
  const {pass,draw,line,initial,canvas,released}=setup();
  const object=line.geometry;
  assert.equal(pass.resize(1280,720,1),true);
  assert.deepEqual(draw(5),[[384,216,1,0]]);
  assert.ok(draw(5)[0][3]>0);
  const seam=draw(12);
  assert.ok(seam.some(([w,h,s])=>w===384 && h===216 && s===1));
  assert.ok(seam.some(([w,h,s])=>w===384 && h===216 && s===0));
  const middle=draw(17);
  assert.ok(middle.length && middle.every(([w,h,s,c])=>w>384 && h>216 && s===0 && c===0));
  assert.deepEqual(draw(25),[]);
  assert.equal(line.material.onBeforeCompile,initial);
  assert.deepEqual(draw(5),[[384,216,1,0]]);
  assert.notEqual(line.material.onBeforeCompile,initial);
  assert.ok(released.size>=2);
  assert.equal(line.geometry,object);
  pass.suspend();
  assert.equal(canvas.width,1);
  pass.resize(1280,720,1);
  assert.deepEqual(draw(5),[[384,216,1,0]]);
  pass.fallback('load');
  assert.equal(line.material.onBeforeCompile,initial);
  assert.equal(pass.enhanced,false);
  assert.equal(pass.resize(1280,720,1),false);
  assert.equal(canvas.dataset.fallback,'load');
});

test('insufficient device limits keep the original title renderer',()=>{
  const {pass,line,initial,canvas}=setup(4096);
  assert.equal(pass.resize(1280,720,1),false);
  assert.equal(line.material.onBeforeCompile,initial);
  assert.equal(canvas.dataset.immersion,'original');
  assert.equal(canvas.dataset.fallback,'limits');
});

test('lost contexts and incomplete render targets release large buffers before gameplay',t=>{
  t.mock.method(console,'warn',()=>{});
  for(const reason of ['render','context']){
    const {pass,canvas,line,initial,draw,gl,events}=setup();
    pass.resize(1280,720,1);
    assert.equal(canvas.width,7680);
    draw(5);
    if(reason==='context')events.webglcontextlost();
    else{
      gl.checkFramebufferStatus=()=>0;
      draw(5);
    }
    assert.equal(canvas.dataset.fallback,reason);
    assert.equal(line.material.onBeforeCompile,initial);
    pass.suspend();
    assert.equal(canvas.width,1);
    assert.equal(canvas.height,1);
  }
});
