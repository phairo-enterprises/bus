import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createNewsroomControls} from '../plate/newsroom-controls.js';
import {buildNewsroomTable,forecastDuration} from '../plate/newsroom-table.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {newsroomArrival} from '../plate/starting-district.js';

const THREE=createRequire(import.meta.url)('../vendor/three-r128.min.js');

class Element extends EventTarget {
  children=[];
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
}

function makeCanvas(){
  const ctx={labels:[],rings:[],
    fillText(s){this.labels.push(s);},arc(x,y,r){this.rings.push({x,y,r});},
    clearRect(){this.labels=[];this.rings=[];},
    drawImage(){},fillRect(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},
    stroke(){},fill(){},save(){},restore(){},clip(){},rect(){}};
  return {getContext:()=>ctx};
}

test('choosing long desk horizons moves the city forecast across the inset without advancing the city',()=>{
  const cities=createLocalPlates();
  cities.vote('gears',0);
  const map={id:'backup-strats',space:cities.layout.space,worldLayout:cities.layout};
  const state={map,mapId:map.id,actor:newsroomArrival};
  const doc={createElement:tag=>tag==='canvas'?makeCanvas():new Element()};
  const desk=createNewsroomControls({doc,readPlaces:()=>cities.places,readSupport:cities.votes,readFeed:()=>'local'});
  const [horizon,places,details]=desk.open(state,0).children;
  const picker=horizon.children[1],cityPicker=places.children[1];
  cityPicker.value='halo';cityPicker.dispatchEvent(new Event('change'));
  assert.deepEqual(picker.children.map(option=>option.textContent),
    ['Now','+0.25 s','+1 s','+5 s','+1 min','+1 hour','+1 day','+7 days']);
  assert.equal(forecastDuration(1),'0.01 s');

  const stage=new THREE.Group();
  const paint=buildNewsroomTable(THREE,stage,item=>item,doc,map);
  const charts=[];
  stage.traverse(object=>{if(object.userData.newsroomChart)charts.push(object.material.map.image.getContext());});
  const [,base]=charts;
  const city=cities.places.find(p=>p.id==='halo'),start={x:city.x,z:city.z};
  let previousGap=0;
  for(const label of ['+1 hour','+1 day','+7 days']){
    picker.value=picker.children.find(option=>option.textContent===label).value;
    picker.dispatchEvent(new Event('change'));
    const forecast=desk.view(state,1);
    paint({newsroom:forecast,newsroomExpanded:true,newsroomSelected:desk.selected});
    assert.ok(base.labels.includes(label));
    assert.match(details.textContent,/Projected at .* in [\d.]+ days if the route holds/);
    const current=base.rings.findLast(p=>p.r===8 && p.x>466 && p.y<330);
    const projected=base.rings.findLast(p=>p.r===6 && p.x>466 && p.y<330);
    assert.ok(current && projected,'current and forecast pins appear in the selected city inset');
    const gap=Math.hypot(projected.x-current.x,projected.y-current.y);
    assert.ok(gap>previousGap+1,'each longer horizon moves the forecast by at least one inset pixel');
    previousGap=gap;
    assert.deepEqual({x:city.x,z:city.z},start);
    if(label==='+7 days'){
      const pin=forecast.places.find(p=>p.id==='halo');
      assert.deepEqual(pin.projected,pin.target);
    }
  }
});
