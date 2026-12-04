import assert from 'node:assert/strict';
import test from 'node:test';
import {CENTER_RESOLUTIONS,FIELD_RADII_KEY,MIDDLE_DISTANCE_KEY,centerBufferSize,centerPixelPitch,
  centerPitchAt,centerRasterMode,centerSoftEdges,readFieldRadii,setCenterRaster,createFieldComparison} from '../plate/plate-display.js';

test('temporary inward field handoff preserves ordinary radii and concurrent preference changes',()=>{
  let resolution=512,radii;
  const comparison=createFieldComparison({farResolution:()=>resolution,setFarResolution:n=>{resolution=n;}},
    (center,outer)=>{radii=[center,outer];});
  const controls=comparison.controls;
  controls.setRadii(7,18);controls.setOuterComparison(true);
  assert.deepEqual(radii,[.01,.02]);assert.equal(controls.farResolution(),2048);
  assert.deepEqual(comparison.configured,{center:7,outer:18,resolution:512});
  controls.setDistance(26);controls.setFarResolution(0);assert.equal(controls.farResolution(),2048);
  assert.equal(controls.setRadii(10,5),false);
  controls.setOuterComparison(false);assert.deepEqual(radii,[7,26]);assert.equal(controls.farResolution(),0);
});

test('a fresh camera uses closer rings while both generations of saved radius preferences retain their physical distances',()=>{
  const records=new Map(),prefs={getItem:key=>records.get(key)??null};
  assert.deepEqual(readFieldRadii(prefs),{center:12,outer:21.75});
  records.set(MIDDLE_DISTANCE_KEY,'40');
  assert.deepEqual(readFieldRadii(prefs),{center:16,outer:40});
  records.set(FIELD_RADII_KEY,JSON.stringify({center:16,outer:29}));
  assert.deepEqual(readFieldRadii(prefs),{center:16,outer:29});
  records.set(FIELD_RADII_KEY,JSON.stringify({center:8.5,outer:17.75}));
  assert.deepEqual(readFieldRadii(prefs),{center:8.5,outer:17.75});
  records.set(FIELD_RADII_KEY,'{invalid');
  records.set(MIDDLE_DISTANCE_KEY,'15');
  assert.deepEqual(readFieldRadii(prefs),{center:12,outer:21.75});
});

test('each Center setting gives a distinct sample width at 1080p while the Donut density and native endpoint stay fixed',()=>{
  const old=centerRasterMode();
  try{
    let previous=Infinity;
    for(const [id] of CENTER_RESOLUTIONS){
      assert.equal(setCenterRaster(id,false),true);
      assert.equal(centerSoftEdges(),id==='blob'||id==='coarser');
      const {width,height}=centerBufferSize(1920,1080);
      assert.ok(width>0 && height>0);
      const pitch=centerPixelPitch(1920,1080,2,0,12);
      assert.ok(pitch<previous);
      previous=pitch;
      assert.equal(centerPitchAt(pitch,1),1);
    }
    assert.equal(previous,1);
    for(const [w,h] of [[391,843],[3840,2160]]){
      assert.deepEqual(centerBufferSize(w,h),{width:w,height:h});
      assert.equal(centerPixelPitch(w,h,2,0,12),1);
    }
    assert.equal(setCenterRaster('unrecognised',false),false);
    assert.equal(centerRasterMode(),'native');
  }finally{setCenterRaster(old,false);}
});
