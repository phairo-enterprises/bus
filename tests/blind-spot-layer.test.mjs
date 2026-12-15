import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import '../plate/observation-map.js';

const point=(x,y,z)=>({x,y,z});
const cameraBasis={eye:point(0,0,0),forward:point(0,0,1),up:point(0,1,0),right:point(1,0,0),
  projection:{x:1,y:1,offsetX:0,offsetY:0}};
const viewport={width:96,height:64};
const limit=ObservationMap.layerLimit;

function pane(){
  const fills=[],stack=[];
  let mask=[],rects=[],paths=[];
  const ctx={
    clearRect(){fills.length=stack.length=0;},beginPath(){rects=[];paths=[];},
    moveTo(x,y){paths.push([[x,y]]);},lineTo(x,y){paths.at(-1).push([x,y]);},closePath(){},stroke(){},
    save(){stack.push(mask);},restore(){mask=stack.pop();},rect(...v){rects.push(v);},
    clip(rule){
      assert.equal(rule,'evenodd');assert.deepEqual(rects[0],[0,0,viewport.width,viewport.height]);
      mask=rects.slice(1);
    },
    fill(){fills.push({color:this.fillStyle,paths,mask,opacity:this.globalAlpha});}
  };
  function ray(x,y){
    assert.equal(stack.length,0);
    const hit=poly=>{
      let odd=false;
      for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const [u,v]=poly[j],[s,t]=poly[i];
        if((v>y)!==(t>y) && u+(s-u)*(y-v)/(t-v)>x)odd=!odd;
      }
      return odd;
    };
    return fills.filter(f=>f.paths.some(hit) &&
      !f.mask.some(([a,b,w,h])=>x>=a && x<a+w && y>=b && y<b+h));
  }
  return {fills,ray,node:{style:{},setAttribute(){},getContext:()=>ctx,remove(){this.removed=true;}}};
}

// A single registered mesh holds a tight stack plus an isolated fragment
// outside the stack. Changing the scene scale keeps screen coverage fixed.
function group(count,distance){
  const vertices=[],indices=[],paint=[];
  function add(z,x,size,color){
    for(const [u,v] of [[-1,1],[1,1],[0,-1]]){
      indices.push(vertices.length);
      vertices.push(point(z*(x+u*size),z*v*size,z));
    }
    paint.push(color);
  }
  for(let i=0;i<count;i++)add(distance*(1+i/100),0,.56,(i+1)*0x020000);
  if(count)add(9000,.82,.10,0x00e075);
  const model={parts:[{vertices,indices,step:3,paint,material:{side:2}}]};
  const snapshot={cameraBasis,primary:point(0,0,1),cabinetHologram:item=>item};
  const scene={space:{plates:[]}};
  const projection=ObservationMap.blindSpots(scene,()=>count?[{x:0,y:0,z:4500,w:18000,h:18000,d:9000,model}]:[],0);
  return {snapshot,projection:{...projection,unitsPerMetre:1}};
}

test('the eight nearest fills survive per ray in both main views, independent of scene depth or mesh count',()=>{
  assert.equal(limit,8);
  for(const distance of [.045,480])for(const count of [0,1,limit,limit+1,74]){
    const {snapshot,projection}=group(count,distance);
    const full=pane(),split=pane();
    const parent={ownerDocument:{createElement:()=>split.node},before(el){assert.equal(el,split.node);}};
    for(const time of [0,150,300]){
      projection.time=time;
      ObservationMap.draw(full.node,snapshot,{...projection,viewport});
      ObservationMap.drawBackdrop(parent,{clientWidth:96,clientHeight:64},snapshot,projection,.74);
      assert.deepEqual(full.fills,split.fills);
      const near=full.ray(48.5,32.5);
      assert.equal(near.length,Math.min(count,limit));
      assert.ok(near.every(f=>f.opacity===.42));
      assert.deepEqual(near.map(f=>f.color),Array.from({length:Math.min(count,limit)},(_,i)=>
        'rgb('+Math.round(25+.57*2*(near.length-i))+',64,65)'));
      assert.equal(full.ray(87.5,32.5).length,Math.min(1,count));
      assert.equal(full.ray(.5,.5).length,0);
    }
    ObservationMap.clearBackdrop(parent);
    assert.equal(split.node.removed,true);
  }
});

test('the projection fits the regular lens in both dock layouts',()=>{
  const css=readFileSync(new URL('../plate/observation-map.css',import.meta.url),'utf8');
  for(const placement of ['', '[data-dock-inside="true"]']){
    const selector='[data-view-layout="second"]'+placement+' :is(';
    const group=css.split(selector)[1]?.split(')')[0]?.split(',');
    assert.ok(['.demo-projection','#scene','.plate-world-fallback'].every(id=>group?.includes(id)));
  }
});
