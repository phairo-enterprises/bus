import assert from 'node:assert/strict';
import test from 'node:test';
import '../plate/observation-map.js';

const point=(x,y,z)=>({x,y,z});
const face=(mesh,ink,points,transparent=true)=>({mesh,color:8*ink,points,opacityScale:1,material:{opacity:1,transparent}});
function triangle(mesh,ink,tilt=0,x=0){
  // Same mean depth at different near depths. Every distinct ink stays visible.
  return face(mesh,ink,[point(x-12,-12,-2*tilt),point(x+12,-12,tilt),point(x,24,tilt)]);
}

// Match both existing compact lenses exactly. With transparent inputs the
// pinned depth grid stays empty and provides the original front-to-back
// ordering reference. Only the ordinary glass polygon alpha differs.
function paint(geometry,glass,width=160,height=160,scale=1){
  const cameraBasis={eye:point(0,0,-96),forward:point(0,0,1),right:point(1,0,0),up:point(0,1,0),
    projection:{x:2,y:2*width/height,offsetX:0,offsetY:0}};
  const events=[];
  let disk=false;
  const ctx={beginPath(){events.push(['beginPath']);disk=false;},
    ellipse(...v){events.push(['ellipse',...v]);disk=true;},
    fill(){events.push(['fill',ctx.fillStyle,glass||disk?ctx.globalAlpha:.26*ctx.globalAlpha]);},
    stroke(){events.push(['stroke',ctx.strokeStyle,ctx.globalAlpha]);}};
  for(const name of ['clearRect','moveTo','lineTo','closePath','save','restore','clip','drawImage']){
    ctx[name]=(...args)=>events.push([name,...args]);
  }
  const selection={geometry,localReach:glass?128:undefined};
  const result=ObservationMap.draw({getContext:()=>ctx},{cameraBasis,primary:point(0,0,0)},
    {selection,compact:true,scale,unitsPerMetre:1,viewport:{width,height}});
  return {events,result};
}

test('compact glass keeps clipped source ranks, equal-depth ties and stable source order',()=>{
  const a={},b={},c={},d={};
  const geometry=[triangle(a,1),triangle(b,2),triangle(c,3),triangle(c,4,8),triangle(b,5,8),
    triangle(a,6,16),triangle(d,7),triangle(d,8,32,2048),triangle(a,9,16),triangle(c,10,8)];
  for(let i=0;i<geometry.length;i++){
    const actual=paint(geometry,true);
    assert.equal(actual.result.drawn,9);
    assert.deepEqual(actual,paint(geometry,false));
    geometry.push(geometry.shift());
  }
});

test('compact glass preserves exact fractional cuts, segments and changing portrait clips',()=>{
  const a={},b={},p={portrait:{x:8,y:0,z:0,hw:8,hh:10,character:true}};
  const geometry=[triangle(a,2),triangle(a,3,8),triangle(b,4),triangle(b,5,8),
    face(a,6,[point(-48,-0,0),point(48,0,0)]),
    face(a,7,[point(-10,12,-96),point(40,10,0),point(12,4,0)]),
    face(b,8,[point(0,0,0),point(0,0,0),point(0,0,0)]),
    face(b,9,[point(12,14,-95.965),point(-32,-18,10),point(2,1,-84)]),
    face(p,10,[point(0,-10,0),point(16,-10,0),point(16,10,0)]),
    face(p,10,[point(0,-10,0),point(16,10,0),point(0,10,0)])];
  geometry[2].points[0].z=128*Number.EPSILON;
  geometry[3].material.opacity=.44;
  geometry[9].points[2].z=-128*Number.EPSILON;
  for(const size of [[160,160,1],[192,96,.55],[128,256,1.75]]){
    const actual=paint(geometry,true,...size);
    assert.deepEqual(actual,paint(geometry,false,...size));
    assert.equal(actual.events.filter(e=>e[0]==='clip').length,1);
    assert.ok(actual.events.some(e=>e[0]==='stroke'));
    p.portrait.x+=1;
    for(const fragment of geometry)if(fragment.mesh===p)for(const v of fragment.points)v.x+=1;
  }
});

test('a placed pin still uses ordinary opaque coverage behind a foreground triangle',()=>{
  const geometry=[face({},1,[point(-40,-40,-32),point(40,-40,-32),point(0,40,-32)],false),
    face({},2,[point(-2,-2,0),point(2,-2,0),point(0,2,0)],false)];
  assert.equal(paint(geometry,false).result.skippedFaces,1);
  assert.equal(paint(geometry,true).result.drawn,2);
});
