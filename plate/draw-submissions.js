// Three r128 resets info.render on each render() call. Read it immediately
// after each pass so auxiliary depth and panorama work survives the next reset.
export function createDrawSubmissions(renderer,onFrame) {
  const calls={world:0,eye:0,panorama:0};
  let triangles=0,lines=0,points=0,finished=false;
  let opaque=0,transparent=0,textured=0;
  // Read the driver's triangle delta at the actual material draw, after the
  // groups, draw ranges, instances and wireframe mode have been resolved.
  if(onFrame && renderer.renderBufferDirect){
    const draw=renderer.renderBufferDirect;
    renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
      const before=renderer.info.render.triangles;
      draw.call(this,camera,scene,geometry,material,object,group);
      const faces=renderer.info.render.triangles-before;
      if(material.transparent)transparent+=faces;else opaque+=faces;
      if(material.map || object.bounceLightTile)textured+=faces;
    };
  }
  function submit(pass) {
    return (scene,camera)=>{
      renderer.render(scene,camera);
      const counts=renderer.info?.render;
      if(!counts)return;
      calls[pass]+=counts.calls;
      triangles+=counts.triangles;
      lines+=counts.lines;
      points+=counts.points;
    };
  }
  return {
    world:submit('world'),eye:submit('eye'),panorama:submit('panorama'),
    begin() {
      calls.world=calls.eye=calls.panorama=0;
      triangles=lines=points=0;
      opaque=transparent=textured=0;
      finished=false;
    },
    finish(){
      finished=true;
      if(renderer.info?.render)onFrame?.(triangles*3+lines*2+points,opaque,transparent,textured);
    },
    inspect() {
      if(!finished || !renderer.info?.render)return null;
      return {...calls,total:calls.world+calls.eye+calls.panorama,triangles,lines,points};
    }
  };
}
