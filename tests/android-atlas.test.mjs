import assert from 'node:assert/strict';
import test from 'node:test';
import {openAndroidRecorder} from '../plate/android-recorder.js';

const image=(n='a')=>({
  id:n.repeat(32),width:480,height:320,details:'Capture time unavailable',marks:[],reviewed:false,
  fields:{frame:'',east:'',north:'',radius:'',bearing:'',height:'1.55',fov:'65'}
});

function fixture(t,views=[{},{}]){
  const globals=['window','document','Image'].map(key=>[key,globalThis[key]]);
  const win=globalThis.window=new EventTarget();
  const photos=[],sent=[],paints=[];
  globalThis.Image=class extends EventTarget {
    constructor(){super();photos.push(this);}
    load(){this.naturalWidth=480;this.dispatchEvent(new Event('load'));}
  };
  globalThis.document={createElement(tag){
    assert.ok(['div','canvas'].includes(tag));
    const g={drawImage(...args){paints.push(args);},beginPath(){},arc(){},fill(){},stroke(){},
      measureText(){return {width:11};},strokeText(){},fillText(){}};
    return Object.assign(new EventTarget(),{tag,setAttribute(){},getContext:()=>g});
  }};
  let page,world,edit;
  const state={recorder:{},atlas:{revision:0,status:'Begin',views,maps:[],offset:0}};
  const android={state,send(action,args){sent.push([action,args]);}};
  function close(){page?.onClose?.();page=null;edit=null;}
  const ctx={
    back:close,show(p){
      // Inputs and commands only on the keyboard. Detached canvases and mesh
      // descriptions must travel through the in-world renderer instead.
      assert.equal(p.content,undefined);
      assert.equal(p.description,undefined);
      close();page=p;
    },
    edit(label,value,submit,cancel,onClose){close();page={id:'edit',onClose};edit={label,value,submit,cancel};},
    currentVisit:()=>()=>true,isPage:id=>page?.id===id
  };
  const display=spec=>{world=spec;return {close(){world=null;},update(args){Object.assign(spec,args);}};};
  function press(id){
    const action=page.items.find(item=>item.id===id&&!item.disabled);
    assert.ok(action,id);
    action.run();
  }
  openAndroidRecorder(ctx,android,display);press('atlas');
  t.after(()=>{
    close();
    for(const [name,value] of globals){
      if(value===undefined)delete globalThis[name];else globalThis[name]=value;
    }
  });
  return {
    photos,sent,paints,press,back:()=>page.back(),
    get edit(){return edit;},get world(){return world;},get page(){return page;},
    update(patch={}){
      state.atlas={...state.atlas,revision:state.atlas.revision+1,...patch};
      win.dispatchEvent(new Event('max-android-state'));
    }
  };
}

test('Android photo, video and picker commands target the intended view without a second action surface',t=>{
  const f=fixture(t);
  assert.equal(f.page.id,'android-atlas');
  f.press('view-0');f.press('pick');f.press('photo');f.back();
  f.press('view-1');f.press('video');
  assert.deepEqual(f.sent,[['atlas.pick',{index:0}],['atlas.photo',{index:0}],['atlas.video',{index:1}]]);
  f.update({busy:true});
  assert.ok(f.page.items.every(item=>item.disabled));
  f.back();f.back();
  f.update({busy:false,views:[{},image('b')]});
  assert.equal(f.page.id,'android-recorder');
  assert.equal(f.photos.length,0);
});

test('billboard hits use intrinsic image coordinates and stale canvases release input',t=>{
  const a=image(),f=fixture(t,[a,{}]);
  f.press('view-0');
  const canvas=f.world.content;
  assert.equal(canvas.tag,'canvas');
  assert.equal(f.photos[0].src,'/__android/atlas/'+a.id+'.jpg');
  let ready=0;
  canvas.addEventListener('max-preview-ready',()=>ready++);
  canvas.androidMark(10,10);
  f.photos[0].load();
  assert.equal(ready,1);
  canvas.androidMark(-1,0);
  canvas.androidMark(0,321);
  canvas.androidMark(120,160);
  assert.deepEqual(f.sent,[['atlas.mark',{index:0,id:a.id,u:.25,v:.5}]]);
  f.update({views:[{...a,marks:[[.25,.5]]},{}]});
  assert.equal(canvas.androidMark,undefined);
  assert.equal(f.photos.length,1);
  assert.equal(f.paints.length,2);
  f.press('undo');
  assert.deepEqual(f.sent.at(-1),['atlas.undo',{index:0,id:a.id}]);
  f.press('camera');f.press('height');
  assert.equal(f.edit.value,'1.55');
  f.edit.submit('1.8');
  assert.deepEqual(f.sent.at(-1),['atlas.field',{index:0,id:a.id,key:'height',value:'1.8'}]);
  f.press('review');
  assert.deepEqual(f.sent.at(-1),['atlas.review',{index:0,id:a.id,reviewed:true}]);
  f.press('bearing');f.update({views:[image('c'),{}]});f.edit.submit('123');
  assert.equal(f.sent.length,4);
  assert.equal(f.page.id,'android-atlas-view-0');
});

test('suggested landmark replacements require confirmation and saved Workshop triangles reach the scene',t=>{
  const f=fixture(t,[image(),image('b')]);
  f.press('panel');f.press('suggest');f.update({replace:true});
  assert.equal(f.page.id,'android-atlas-replace');f.back();f.update({replace:false});
  f.press('suggest');f.update({replace:true});f.press('replace');f.update({replace:false});
  f.press('surface');
  assert.deepEqual(f.sent.map(([name])=>name),[
    'atlas.panel','atlas.suggest','atlas.keep','atlas.suggest','atlas.replace','atlas.surface'
  ]);
  const geometry={title:'Landmark',triangles:[{color:0xabcdef,vertices:[[0,0,0],[1,2,3],[5,6,7]]}]};
  f.update({geometry});
  assert.equal(f.world.content.androidGeometry,geometry);
  f.press('maps');
  const id='abcdef'.repeat(4)+'-2';
  f.update({maps:[{id,label:'Local map'}],more:true});
  f.press('next');f.update({maps:[{id,label:'Local map'}],offset:10,more:false});
  f.press(id);f.press('previous');
  assert.deepEqual(f.sent.slice(-4),[
    ['atlas.maps',{offset:0}],['atlas.maps',{offset:10}],['atlas.export',{id}],['atlas.maps',{offset:0}]
  ]);
});
