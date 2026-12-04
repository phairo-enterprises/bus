import {locusText} from './locus-canvas.js';
import {arcadeColors,arcadeFinish,swatchCss} from './arcade-palette.js';
import {restaurantCounter} from './restaurant-sections.js';

export function nearestRestaurant(sections,actor){
  let closest=null,best=32**2;
  for(const section of sections){
    const d=(actor.x-section.x)**2+(actor.y-section.y)**2+(actor.z-section.z)**2;
    if(d<=best){best=d;closest=section;}
  }
  return closest;
}

// The counter, canopy and sign are children of one pickable landmark in both renderers.
export function buildRestaurantSections(T,stage,own,sections){
  const cube=own(new T.BoxGeometry(1,1,1)),materials=new Map();
  function material(color,opacity=1){
    const key=color+'/'+opacity;
    if(!materials.has(key))materials.set(key,own(new T.MeshBasicMaterial({
      color,opacity,transparent:opacity<1,depthWrite:opacity===1
    })));
    return materials.get(key);
  }
  for(const section of sections){
    const counter=restaurantCounter(section),f=arcadeFinish(section.color??arcadeColors.cyan);
    const group=new T.Group();
    group.position.set(counter.x,-section.y,counter.z);
    group.userData.landmarkId=section.id;
    function part(x,y,z,w,h,d,color,tilt=0,opacity=1){
      const mesh=new T.Mesh(cube,material(color,opacity));
      mesh.scale.set(w,h,d);mesh.position.set(x,y,z);mesh.rotation.x=tilt;
      group.add(mesh);
    }
    part(0,6,0,18,12,6,f.dark);
    part(0,12.75,0,20,2.5,8,f.enamel);
    part(0,10.75,-3.1,18,1.2,1,f.accent);
    for(const x of [-8.5,8.5])part(x,20,2.4,1.3,16,1.3,f.edge);
    part(0,27.25,-.4,20,1.6,8,f.shine,-.14,.80);
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=40;
    const c=canvas.getContext('2d',{willReadFrequently:true});
    c.fillStyle=swatchCss(f.dark);c.fillRect(0,0,192,40);
    c.fillStyle=swatchCss(f.lamp);c.fillRect(0,37,192,3);
    c.font='bold 23px monospace';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#fff';locusText.fill(c,'RESTAURANT',96,19);
    const map=own(new T.CanvasTexture(canvas));map.magFilter=T.NearestFilter;
    const sign=new T.Sprite(own(new T.SpriteMaterial({map,transparent:true,depthWrite:false})));
    sign.scale.set(30,6.25,1);sign.position.set(0,33,-1);
    sign.userData.hitUv=[0,1,0,1];group.add(sign);stage.add(group);
  }
}
