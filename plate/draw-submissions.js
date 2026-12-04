// Three r128 resets info.render on each render() call. Read it immediately
// after each pass so auxiliary depth and panorama work survives the next reset.
export function createDrawSubmissions(renderer) {
  const calls={world:0,eye:0,panorama:0};
  let triangles=0,lines=0,points=0,finished=false;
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
      finished=false;
    },
    finish(){finished=true;},
    inspect() {
      if(!finished || !renderer.info?.render)return null;
      return {...calls,total:calls.world+calls.eye+calls.panorama,triangles,lines,points};
    }
  };
}
